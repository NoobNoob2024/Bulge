/**
 * Exec Approvals Storage
 * 
 * Layer 2: Function
 * 
 * File storage operations for exec approvals.
 * Migrated from infra/exec-approvals.ts
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { resolveStateDir } from "../../../config/paths.js";
import type { ExecApprovalDecision } from "../../../core/tanther/tanther-openclaw-contracts.js";
import type { ExecAsk, ExecSecurity } from "../../../core/tanther/common-space.js";

const DEFAULT_AGENT_ID = "main";
const LEGACY_DEFAULT_AGENT_ID = "default";

export const DEFAULT_EXEC_APPROVAL_TIMEOUT_MS = 120_000;

export type ExecAllowlistEntry = {
  id?: string;
  pattern: string;
  lastUsedAt?: number;
  lastUsedCommand?: string;
  lastResolvedPath?: string;
};

export type SkillBinTrustEntry = {
  name: string;
  resolvedPath: string;
};

export type ExecApprovalsDefaults = {
  security?: ExecSecurity;
  ask?: ExecAsk;
  askFallback?: ExecSecurity;
  autoAllowSkills?: boolean;
};

export type ExecApprovalsAgent = ExecApprovalsDefaults & {
  allowlist?: ExecAllowlistEntry[];
};

export type ExecApprovalsFile = {
  version: 1;
  defaults?: ExecApprovalsDefaults;
  socket?: {
    path?: string;
    token?: string;
    defaults?: ExecApprovalsDefaults;
  };
  agents?: Record<string, ExecApprovalsAgent>;
};

export type ExecApprovalsSnapshot = {
  path: string;
  exists: boolean;
  hash: string;
  raw: string | null;
  file: ExecApprovalsFile;
};

export type ExecApprovalsResolved = {
  path: string;
  exists: boolean;
  socketPath: string;
  token: string;
  defaults: Required<ExecApprovalsDefaults>;
  agent: Required<ExecApprovalsDefaults>;
  allowlist: ExecAllowlistEntry[];
  file: ExecApprovalsFile;
};

function hashExecApprovalsRaw(raw: string | null | undefined): string {
  return crypto
    .createHash("sha256")
    .update(raw ?? "")
    .digest("hex");
}

function normalizeAllowlistPattern(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed.toLowerCase() : null;
}

function mergeLegacyAgent(
  current: ExecApprovalsAgent,
  legacy: ExecApprovalsAgent,
): ExecApprovalsAgent {
  const allowlist: ExecAllowlistEntry[] = [];
  const seen = new Set<string>();
  const pushEntry = (entry: ExecAllowlistEntry) => {
    const key = normalizeAllowlistPattern(entry.pattern);
    if (!key || seen.has(key)) {
      return;
    }
    seen.add(key);
    allowlist.push(entry);
  };
  for (const entry of current.allowlist ?? []) {
    pushEntry(entry);
  }
  for (const entry of legacy.allowlist ?? []) {
    pushEntry(entry);
  }

  return {
    security: current.security ?? legacy.security,
    ask: current.ask ?? legacy.ask,
    askFallback: current.askFallback ?? legacy.askFallback,
    autoAllowSkills: current.autoAllowSkills ?? legacy.autoAllowSkills,
    allowlist: allowlist.length > 0 ? allowlist : undefined,
  };
}

function normalizeDefaults(value: ExecApprovalsDefaults | undefined): ExecApprovalsDefaults | undefined {
  if (!value) {
    return undefined;
  }
  return {
    ...(value.security ? { security: value.security } : {}),
    ...(value.ask ? { ask: value.ask } : {}),
    ...(value.askFallback ? { askFallback: value.askFallback } : {}),
    ...(typeof value.autoAllowSkills === "boolean"
      ? { autoAllowSkills: value.autoAllowSkills }
      : {}),
  };
}

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

function normalizeAllowlistEntries(value: unknown): ExecAllowlistEntry[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const normalized: ExecAllowlistEntry[] = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const pattern = entry.trim();
      if (pattern) {
        normalized.push({ pattern });
      }
      continue;
    }
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const pattern = typeof record.pattern === "string" ? record.pattern.trim() : "";
    if (!pattern) {
      continue;
    }
    normalized.push({
      ...(typeof record.id === "string" && record.id.trim() ? { id: record.id.trim() } : {}),
      pattern,
      ...(typeof record.lastUsedAt === "number" ? { lastUsedAt: record.lastUsedAt } : {}),
      ...(typeof record.lastUsedCommand === "string" && record.lastUsedCommand
        ? { lastUsedCommand: record.lastUsedCommand }
        : {}),
      ...(typeof record.lastResolvedPath === "string" && record.lastResolvedPath
        ? { lastResolvedPath: record.lastResolvedPath }
        : {}),
    });
  }
  return normalized.length > 0 ? normalized : undefined;
}

function normalizeAgent(agent: ExecApprovalsAgent | undefined): ExecApprovalsAgent {
  return {
    ...(agent?.security ? { security: agent.security } : {}),
    ...(agent?.ask ? { ask: agent.ask } : {}),
    ...(agent?.askFallback ? { askFallback: agent.askFallback } : {}),
    ...(typeof agent?.autoAllowSkills === "boolean"
      ? { autoAllowSkills: agent.autoAllowSkills }
      : {}),
    ...(normalizeAllowlistEntries(agent?.allowlist) ? { allowlist: normalizeAllowlistEntries(agent?.allowlist) } : {}),
  };
}

export function normalizeExecApprovals(file: ExecApprovalsFile): ExecApprovalsFile {
  const agents: Record<string, ExecApprovalsAgent> = {};
  const sourceAgents = file.agents ?? {};
  for (const [id, rawAgent] of Object.entries(sourceAgents)) {
    const normalizedId = id === LEGACY_DEFAULT_AGENT_ID ? DEFAULT_AGENT_ID : id;
    const agent = normalizeAgent(rawAgent);
    const existing = agents[normalizedId];
    if (!existing) {
      agents[normalizedId] = agent;
      continue;
    }
    agents[normalizedId] =
      id === LEGACY_DEFAULT_AGENT_ID ? mergeLegacyAgent(existing, agent) : mergeLegacyAgent(agent, existing);
  }
  return {
    version: 1,
    defaults: normalizeDefaults(file.defaults),
    socket: file.socket
      ? {
        ...file.socket,
          defaults: normalizeDefaults(file.socket.defaults),
        }
      : undefined,
    agents,
  };
}

export function resolveExecApprovalsPath(): string {
  return path.join(resolveStateDir(process.env), "exec-approvals.json");
}

export function resolveExecApprovalsSocketPath(): string {
  return path.join(resolveStateDir(process.env), "exec-approvals.sock");
}

export function mergeExecApprovalsSocketDefaults(params: {
  normalized: ExecApprovalsFile;
  current?: ExecApprovalsFile;
}): ExecApprovalsFile {
  const { normalized, current } = params;
  const defaults = {
    ...current?.socket?.defaults,
    ...normalized.socket?.defaults,
  };
  return {
    ...normalized,
    socket: {
      path: resolveExecApprovalsSocketPath(),
      token: "",
      ...current?.socket,
      ...normalized.socket,
      ...(Object.keys(defaults).length > 0 ? { defaults } : {}),
    },
  };
}

export function readExecApprovalsSnapshot(): ExecApprovalsSnapshot {
  const filePath = resolveExecApprovalsPath();
  let raw: string | null = null;
  let exists = false;
  try {
    exists = fs.existsSync(filePath);
    if (exists) {
      raw = fs.readFileSync(filePath, "utf8");
    }
  } catch {
    // ignore
  }
  let parsed: unknown = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  const file =
    parsed && typeof parsed === "object" && (parsed as { version?: unknown }).version === 1
      ? normalizeExecApprovals(parsed as ExecApprovalsFile)
      : normalizeExecApprovals({ version: 1, agents: {} });
  return {
    path: filePath,
    exists,
    hash: hashExecApprovalsRaw(raw),
    raw,
    file,
  };
}

export function loadExecApprovals(): ExecApprovalsFile {
  const filePath = resolveExecApprovalsPath();
  try {
    if (!fs.existsSync(filePath)) {
      return normalizeExecApprovals({ version: 1, agents: {} });
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as ExecApprovalsFile;
    if (parsed?.version !== 1) {
      return normalizeExecApprovals({ version: 1, agents: {} });
    }
    return normalizeExecApprovals(parsed);
  } catch {
    return normalizeExecApprovals({ version: 1, agents: {} });
  }
}

export function saveExecApprovals(file: ExecApprovalsFile) {
  const filePath = resolveExecApprovalsPath();
  ensureDir(filePath);
  fs.writeFileSync(filePath, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // best-effort on platforms without chmod
  }
}

export function ensureExecApprovals(): ExecApprovalsFile {
  const loaded = loadExecApprovals();
  const file = mergeExecApprovalsSocketDefaults({ normalized: loaded, current: loaded });
  file.socket = {
    ...file.socket,
    path: file.socket?.path || resolveExecApprovalsSocketPath(),
    token: file.socket?.token || crypto.randomBytes(24).toString("base64url").slice(0, 32),
  };
  saveExecApprovals(file);
  return file;
}

export function recordAllowlistUse(
  file: ExecApprovalsFile,
  agentId: string | undefined,
  entry: ExecAllowlistEntry,
  commandText?: string,
  resolvedPath?: string,
): ExecApprovalsFile {
  const agents = file.agents ?? {};
  const targetAgentId =
    (typeof agentId === "string" && agentId.trim()) || Object.keys(agents)[0] || "main";
  const agent = agents[targetAgentId] ?? {};
  const allowlist = [...(agent.allowlist ?? [])];
  const nextEntry: ExecAllowlistEntry = {
    ...entry,
    id: entry.id ?? crypto.randomUUID(),
    pattern: entry.pattern.trim(),
    lastUsedAt: Date.now(),
    lastUsedCommand: commandText ?? entry.lastUsedCommand,
    lastResolvedPath: resolvedPath ?? entry.lastResolvedPath,
  };
  const existingIndex = allowlist.findIndex(
    (e) => normalizeAllowlistPattern(e.pattern) === normalizeAllowlistPattern(entry.pattern),
  );
  if (existingIndex >= 0) {
    allowlist[existingIndex] = {
      ...allowlist[existingIndex],
      ...nextEntry,
    };
  } else {
    allowlist.push(nextEntry);
  }
  const updated = {
    ...file,
    agents: {
      ...agents,
      [targetAgentId]: {
        ...agent,
        allowlist,
      },
    },
  };
  saveExecApprovals(updated);
  file.agents = updated.agents;
  file.socket = updated.socket;
  file.defaults = updated.defaults;
  return updated;
}

export function addAllowlistEntry(
  file: ExecApprovalsFile,
  agentId: string,
  pattern: string,
): { file: ExecApprovalsFile; entry: ExecAllowlistEntry } {
  const trimmed = pattern.trim();
  const agents = file.agents ?? {};
  const existing =
    agents[agentId]?.allowlist?.find(
      (item) => normalizeAllowlistPattern(item.pattern) === normalizeAllowlistPattern(trimmed),
    ) ?? null;
  if (!trimmed) {
    return { file, entry: existing ?? { pattern: "" } };
  }
  if (existing) {
    const updated = recordAllowlistUse(file, agentId, existing);
    return {
      file: updated,
      entry:
        updated.agents?.[agentId]?.allowlist?.find(
          (item) => normalizeAllowlistPattern(item.pattern) === normalizeAllowlistPattern(trimmed),
        ) ?? existing,
    };
  }
  const entry: ExecAllowlistEntry = {
    id: crypto.randomUUID(),
    pattern: trimmed,
  };
  const updated = recordAllowlistUse(file, agentId, entry);
  return { file: updated, entry };
}

// Re-export from core
export { type ExecApprovalDecision } from "../../../core/tanther/tanther-openclaw-contracts.js";

// Additional types from legacy infra/exec-approvals.ts
export type ExecApprovalRequest = {
  id: string;
  request: import("../../../core/tanther/tanther-openclaw-contracts.js").ExecApprovalRequestPayload;
  createdAtMs: number;
  expiresAtMs: number;
};

export type ExecApprovalResolved = {
  id: string;
  decision: import("../../../core/tanther/tanther-openclaw-contracts.js").ExecApprovalDecision;
  resolvedBy?: string | null;
  ts: number;
  request?: ExecApprovalRequest["request"];
};
