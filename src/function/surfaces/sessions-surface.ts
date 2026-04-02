import fs from "node:fs";
import type { ModelCatalogEntry } from "../../agents/model-catalog.js";
import { resolveDefaultAgentId } from "../../agents/agent-scope.js";
import { loadConfig } from "../../config/config.js";
import {
  loadSessionStore,
  resolveMainSessionKey,
  type SessionEntry,
  updateSessionStore,
} from "../../config/sessions.js";
import type {
  SessionsCompactParams,
  SessionsDeleteParams,
  SessionsListParams,
  SessionsPatchParams,
  SessionsPreviewParams,
  SessionsResetParams,
  SessionsResolveParams,
} from "../../gateway/protocol/index.js";
import { ErrorCodes, errorShape } from "../../gateway/protocol/index.js";
import {
  archiveSessionTranscriptsForSession,
  cleanupSessionBeforeMutation,
  emitSessionUnboundLifecycleEvent,
  performGatewaySessionReset,
} from "../../gateway/session-reset-service.js";
import {
  archiveFileOnDisk,
  listSessionsFromStore,
  loadCombinedSessionStoreForGateway,
  loadSessionEntry,
  migrateAndPruneGatewaySessionStoreKey,
  readSessionPreviewItemsFromTranscript,
  resolveGatewaySessionStoreTarget,
  resolveSessionModelRef,
  resolveSessionTranscriptCandidates,
  type SessionsPatchResult,
  type SessionsPreviewEntry,
  type SessionsPreviewResult,
  readSessionMessages,
} from "./session-store.js";
import { applySessionsPatchToStore } from "../../gateway/sessions-patch.js";
import { resolveSessionKeyFromResolveParams } from "../../gateway/sessions-resolve.js";
import { normalizeAgentId, parseAgentSessionKey } from "../../core/routing/session-key.js";
import { GATEWAY_CLIENT_IDS } from "../../gateway/protocol/client-info.js";
import type { GatewayClient } from "../../gateway/server-methods/types.js";

function requireSessionKeyValue(key: unknown): string {
  const raw =
    typeof key === "string"
      ? key
      : typeof key === "number"
        ? String(key)
        : typeof key === "bigint"
          ? String(key)
          : "";
  const normalized = raw.trim();
  if (!normalized) {
    throw new Error("key required");
  }
  return normalized;
}

function resolveGatewaySessionTargetFromKey(key: string) {
  const cfg = loadConfig();
  const target = resolveGatewaySessionStoreTarget({ cfg, key });
  return { cfg, target, storePath: target.storePath };
}

export function assertSessionMutationAllowed(params: {
  action: "patch" | "delete";
  client: GatewayClient | null;
  isWebchatConnect: (params: GatewayClient["connect"] | null | undefined) => boolean;
}) {
  if (!params.client?.connect || !params.isWebchatConnect(params.client.connect)) {
    return;
  }
  if (params.client.connect.client.id === GATEWAY_CLIENT_IDS.CONTROL_UI) {
    return;
  }
  throw errorShape(
    ErrorCodes.INVALID_REQUEST,
    `webchat clients cannot ${params.action} sessions; use chat.send for session-scoped updates`,
  );
}

export function buildSessionsList(params: SessionsListParams) {
  const cfg = loadConfig();
  const { storePath, store } = loadCombinedSessionStoreForGateway(cfg);
  return listSessionsFromStore({
    cfg,
    storePath,
    store,
    opts: params,
  });
}

export function buildSessionsPreview(params: SessionsPreviewParams): SessionsPreviewResult {
  const keysRaw = Array.isArray(params.keys) ? params.keys : [];
  const keys = keysRaw
    .map((key) => String(key ?? "").trim())
    .filter(Boolean)
    .slice(0, 64);
  const limit =
    typeof params.limit === "number" && Number.isFinite(params.limit) ? Math.max(1, params.limit) : 12;
  const maxChars =
    typeof params.maxChars === "number" && Number.isFinite(params.maxChars)
      ? Math.max(20, params.maxChars)
      : 240;

  if (keys.length === 0) {
    return { ts: Date.now(), previews: [] };
  }

  const cfg = loadConfig();
  const storeCache = new Map<string, Record<string, SessionEntry>>();
  const previews: SessionsPreviewEntry[] = [];

  for (const key of keys) {
    try {
      const storeTarget = resolveGatewaySessionStoreTarget({ cfg, key, scanLegacyKeys: false });
      const store =
        storeCache.get(storeTarget.storePath) ?? loadSessionStore(storeTarget.storePath);
      storeCache.set(storeTarget.storePath, store);
      const target = resolveGatewaySessionStoreTarget({
        cfg,
        key,
        store,
      });
      const entry = target.storeKeys.map((candidate) => store[candidate]).find(Boolean);
      if (!entry?.sessionId) {
        previews.push({ key, status: "missing", items: [] });
        continue;
      }
      const items = readSessionPreviewItemsFromTranscript(
        entry.sessionId,
        target.storePath,
        entry.sessionFile,
        target.agentId,
        limit,
        maxChars,
      );
      previews.push({
        key,
        status: items.length > 0 ? "ok" : "empty",
        items,
      });
    } catch {
      previews.push({ key, status: "error", items: [] });
    }
  }

  return { ts: Date.now(), previews };
}

export async function buildSessionsResolve(params: SessionsResolveParams) {
  const cfg = loadConfig();
  return await resolveSessionKeyFromResolveParams({ cfg, p: params });
}

export async function buildSessionsPatch(params: {
  patch: SessionsPatchParams;
  loadGatewayModelCatalog: () => Promise<ModelCatalogEntry[]>;
  bypassModelAllowlist?: boolean;
  modelOverrideSource?: "control-ui";
}) {
  const key = requireSessionKeyValue(params.patch.key);
  const { cfg, target, storePath } = resolveGatewaySessionTargetFromKey(key);
  const applied = await updateSessionStore(storePath, async (store) => {
    const { primaryKey } = migrateAndPruneGatewaySessionStoreKey({ cfg, key, store });
    return await applySessionsPatchToStore({
      cfg,
      store,
      storeKey: primaryKey,
      patch: params.patch,
      loadGatewayModelCatalog: params.loadGatewayModelCatalog,
      bypassModelAllowlist: params.bypassModelAllowlist === true,
      modelOverrideSource: params.modelOverrideSource,
    });
  });
  if (!applied.ok) {
    return applied;
  }
  const parsed = parseAgentSessionKey(target.canonicalKey ?? key);
  const agentId = normalizeAgentId(parsed?.agentId ?? resolveDefaultAgentId(cfg));
  const resolved = resolveSessionModelRef(cfg, applied.entry, agentId);
  const result: SessionsPatchResult = {
    ok: true,
    path: storePath,
    key: target.canonicalKey,
    entry: applied.entry,
    resolved: {
      modelProvider: resolved.provider,
      model: resolved.model,
    },
  };
  return result;
}

export async function buildSessionsReset(params: SessionsResetParams) {
  const key = requireSessionKeyValue(params.key);
  const reason = params.reason === "new" ? "new" : "reset";
  return await performGatewaySessionReset({
    key,
    reason,
    commandSource: "gateway:sessions.reset",
  });
}

export async function buildSessionsDelete(params: SessionsDeleteParams) {
  const key = requireSessionKeyValue(params.key);
  const { cfg, target, storePath } = resolveGatewaySessionTargetFromKey(key);
  const mainKey = resolveMainSessionKey(cfg);
  if (target.canonicalKey === mainKey) {
    throw errorShape(
      ErrorCodes.INVALID_REQUEST,
      `Cannot delete the main session (${mainKey}).`,
    );
  }

  const deleteTranscript = typeof params.deleteTranscript === "boolean" ? params.deleteTranscript : true;
  const { entry, legacyKey, canonicalKey } = loadSessionEntry(key);
  const mutationCleanupError = await cleanupSessionBeforeMutation({
    cfg,
    key,
    target,
    entry,
    legacyKey,
    canonicalKey,
    reason: "session-delete",
  });
  if (mutationCleanupError) {
    throw mutationCleanupError;
  }

  const sessionId = entry?.sessionId;
  const deleted = await updateSessionStore(storePath, (store) => {
    const { primaryKey } = migrateAndPruneGatewaySessionStoreKey({ cfg, key, store });
    const hadEntry = Boolean(store[primaryKey]);
    if (hadEntry) {
      delete store[primaryKey];
    }
    return hadEntry;
  });

  const archived =
    deleted && deleteTranscript
      ? archiveSessionTranscriptsForSession({
          sessionId,
          storePath,
          sessionFile: entry?.sessionFile,
          agentId: target.agentId,
          reason: "deleted",
        })
      : [];
  if (deleted) {
    const emitLifecycleHooks = params.emitLifecycleHooks !== false;
    await emitSessionUnboundLifecycleEvent({
      targetSessionKey: target.canonicalKey ?? key,
      reason: "session-delete",
      emitHooks: emitLifecycleHooks,
    });
  }

  return { ok: true as const, key: target.canonicalKey, deleted, archived };
}

export function buildSessionMessages(params: {
  key?: unknown;
  sessionKey?: unknown;
  limit?: unknown;
}) {
  const key = requireSessionKeyValue(params.key ?? params.sessionKey);
  const limit =
    typeof params.limit === "number" && Number.isFinite(params.limit)
      ? Math.max(1, Math.floor(params.limit))
      : 200;

  const { target, storePath } = resolveGatewaySessionTargetFromKey(key);
  const store = loadSessionStore(storePath);
  const entry = target.storeKeys.map((k) => store[k]).find(Boolean);
  if (!entry?.sessionId) {
    return { messages: [] };
  }
  const allMessages = readSessionMessages(entry.sessionId, storePath, entry.sessionFile);
  const messages = limit < allMessages.length ? allMessages.slice(-limit) : allMessages;
  return { messages };
}

export async function buildSessionsCompact(params: SessionsCompactParams) {
  const key = requireSessionKeyValue(params.key);
  const maxLines =
    typeof params.maxLines === "number" && Number.isFinite(params.maxLines)
      ? Math.max(1, Math.floor(params.maxLines))
      : 400;

  const { cfg, target, storePath } = resolveGatewaySessionTargetFromKey(key);
  const compactTarget = await updateSessionStore(storePath, (store) => {
    const { entry, primaryKey } = migrateAndPruneGatewaySessionStoreKey({ cfg, key, store });
    return { entry, primaryKey };
  });
  const entry = compactTarget.entry;
  const sessionId = entry?.sessionId;
  if (!sessionId) {
    return {
      ok: true as const,
      key: target.canonicalKey,
      compacted: false,
      reason: "no sessionId",
    };
  }

  const filePath = resolveSessionTranscriptCandidates(
    sessionId,
    storePath,
    entry?.sessionFile,
    target.agentId,
  ).find((candidate) => fs.existsSync(candidate));
  if (!filePath) {
    return {
      ok: true as const,
      key: target.canonicalKey,
      compacted: false,
      reason: "no transcript",
    };
  }

  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= maxLines) {
    return {
      ok: true as const,
      key: target.canonicalKey,
      compacted: false,
      kept: lines.length,
    };
  }

  const archived = archiveFileOnDisk(filePath, "bak");
  const keptLines = lines.slice(-maxLines);
  fs.writeFileSync(filePath, `${keptLines.join("\n")}\n`, "utf-8");

  await updateSessionStore(storePath, (store) => {
    const entryKey = compactTarget.primaryKey;
    const entryToUpdate = store[entryKey];
    if (!entryToUpdate) {
      return;
    }
    delete entryToUpdate.inputTokens;
    delete entryToUpdate.outputTokens;
    delete entryToUpdate.totalTokens;
    delete entryToUpdate.totalTokensFresh;
    entryToUpdate.updatedAt = Date.now();
  });

  return {
    ok: true as const,
    key: target.canonicalKey,
    compacted: true,
    archived,
    kept: keptLines.length,
  };
}
