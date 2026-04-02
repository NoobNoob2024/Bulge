import { randomUUID } from "node:crypto";
import { loadConfig } from "../../config/config.js";
import {
  clearApnsRegistrationIfCurrent,
  loadApnsRegistration,
  sendApnsAlert,
  sendApnsBackgroundWake,
  shouldClearStoredApnsRegistration,
  resolveApnsAuthConfigFromEnv,
  resolveApnsRelayConfigFromEnv,
} from "../../infra/push-apns.js";
import { isNodeCommandAllowed, resolveNodeCommandAllowlist } from "../../gateway/node-command-policy.js";
import { sanitizeNodeInvokeParamsForForwarding } from "../../gateway/node-invoke-sanitize.js";
import { ErrorCodes, errorShape, validateNodeInvokeResultParams } from "../../gateway/protocol/index.js";
import type {
  GatewayClient,
  GatewayRequestContext,
  GatewayRequestHandler,
} from "../../gateway/server-methods/types.js";
import {
  respondInvalidParams,
  respondUnavailableOnNodeInvokeError,
  safeParseJson,
} from "../../gateway/server-methods/transport-helpers.js";

export const NODE_WAKE_RECONNECT_WAIT_MS = 3_000;
export const NODE_WAKE_RECONNECT_RETRY_WAIT_MS = 12_000;
export const NODE_WAKE_RECONNECT_POLL_MS = 150;
const NODE_WAKE_THROTTLE_MS = 15_000;
const NODE_WAKE_NUDGE_THROTTLE_MS = 10 * 60_000;
const NODE_PENDING_ACTION_TTL_MS = 10 * 60_000;
const NODE_PENDING_ACTION_MAX_PER_NODE = 64;

type NodeWakeState = {
  lastWakeAtMs: number;
  inFlight?: Promise<NodeWakeAttempt>;
};

type NodeWakeAttempt = {
  available: boolean;
  throttled: boolean;
  path: "throttled" | "no-registration" | "no-auth" | "sent" | "send-error";
  durationMs: number;
  apnsStatus?: number;
  apnsReason?: string;
};

type NodeWakeNudgeAttempt = {
  sent: boolean;
  throttled: boolean;
  reason: "throttled" | "no-registration" | "no-auth" | "send-error" | "apns-not-ok" | "sent";
  durationMs: number;
  apnsStatus?: number;
  apnsReason?: string;
};

type PendingNodeAction = {
  id: string;
  nodeId: string;
  command: string;
  paramsJSON?: string;
  idempotencyKey: string;
  enqueuedAtMs: number;
};

const nodeWakeById = new Map<string, NodeWakeState>();
const nodeWakeNudgeById = new Map<string, number>();
const pendingNodeActionsById = new Map<string, PendingNodeAction[]>();

function resolveDirectNodePushConfig() {
  return resolveApnsAuthConfigFromEnv(process.env).then((auth) =>
    auth.ok ? { ok: true as const, auth: auth.value } : { ok: false as const, error: auth.error },
  );
}

function resolveRelayNodePushConfig() {
  const relay = resolveApnsRelayConfigFromEnv(process.env, loadConfig().gateway);
  return relay.ok
    ? { ok: true as const, relayConfig: relay.value }
    : { ok: false as const, error: relay.error };
}

async function clearStaleApnsRegistrationIfNeeded(
  registration: NonNullable<Awaited<ReturnType<typeof loadApnsRegistration>>>,
  nodeId: string,
  params: { status: number; reason?: string },
) {
  if (!shouldClearStoredApnsRegistration({ registration, result: params })) {
    return;
  }
  await clearApnsRegistrationIfCurrent({ nodeId, registration });
}

async function delayMs(ms: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function isForegroundRestrictedIosCommand(command: string): boolean {
  return (
    command === "canvas.present" ||
    command === "canvas.navigate" ||
    command.startsWith("canvas.") ||
    command.startsWith("camera.") ||
    command.startsWith("screen.") ||
    command.startsWith("talk.")
  );
}

function shouldQueueAsPendingForegroundAction(params: {
  platform?: string;
  command: string;
  error: unknown;
}): boolean {
  const platform = (params.platform ?? "").trim().toLowerCase();
  if (!platform.startsWith("ios") && !platform.startsWith("ipados")) {
    return false;
  }
  if (!isForegroundRestrictedIosCommand(params.command)) {
    return false;
  }
  const error =
    params.error && typeof params.error === "object"
      ? (params.error as { code?: unknown; message?: unknown })
      : null;
  const code = typeof error?.code === "string" ? error.code.trim().toUpperCase() : "";
  const message = typeof error?.message === "string" ? error.message.trim().toUpperCase() : "";
  return code === "NODE_BACKGROUND_UNAVAILABLE" || message.includes("BACKGROUND_UNAVAILABLE");
}

function prunePendingNodeActions(nodeId: string, nowMs: number): PendingNodeAction[] {
  const queue = pendingNodeActionsById.get(nodeId) ?? [];
  const minTimestampMs = nowMs - NODE_PENDING_ACTION_TTL_MS;
  const live = queue.filter((entry) => entry.enqueuedAtMs >= minTimestampMs);
  if (live.length === 0) {
    pendingNodeActionsById.delete(nodeId);
    return [];
  }
  pendingNodeActionsById.set(nodeId, live);
  return live;
}

function enqueuePendingNodeAction(params: {
  nodeId: string;
  command: string;
  paramsJSON?: string;
  idempotencyKey: string;
}): PendingNodeAction {
  const nowMs = Date.now();
  const queue = prunePendingNodeActions(params.nodeId, nowMs);
  const existing = queue.find((entry) => entry.idempotencyKey === params.idempotencyKey);
  if (existing) {
    return existing;
  }
  const entry: PendingNodeAction = {
    id: randomUUID(),
    nodeId: params.nodeId,
    command: params.command,
    paramsJSON: params.paramsJSON,
    idempotencyKey: params.idempotencyKey,
    enqueuedAtMs: nowMs,
  };
  queue.push(entry);
  if (queue.length > NODE_PENDING_ACTION_MAX_PER_NODE) {
    queue.splice(0, queue.length - NODE_PENDING_ACTION_MAX_PER_NODE);
  }
  pendingNodeActionsById.set(params.nodeId, queue);
  return entry;
}

function listPendingNodeActions(nodeId: string): PendingNodeAction[] {
  return prunePendingNodeActions(nodeId, Date.now());
}

function resolveAllowedPendingNodeActions(params: {
  nodeId: string;
  client: { connect?: { client?: { platform?: string; deviceFamily?: string }; commands?: string[] } | null } | null;
}): PendingNodeAction[] {
  const pending = listPendingNodeActions(params.nodeId);
  if (pending.length === 0) {
    return pending;
  }
  const connect = params.client?.connect;
  const declaredCommands = Array.isArray(connect?.commands) ? connect.commands : [];
  const allowlist = resolveNodeCommandAllowlist(loadConfig(), {
    platform: connect?.client?.platform,
    deviceFamily: connect?.client?.deviceFamily,
  });
  const allowed = pending.filter((entry) => {
    const result = isNodeCommandAllowed({
      command: entry.command,
      declaredCommands,
      allowlist,
    });
    return result.ok;
  });
  if (allowed.length !== pending.length) {
    if (allowed.length === 0) {
      pendingNodeActionsById.delete(params.nodeId);
    } else {
      pendingNodeActionsById.set(params.nodeId, allowed);
    }
  }
  return allowed;
}

function ackPendingNodeActions(nodeId: string, ids: string[]): PendingNodeAction[] {
  if (ids.length === 0) {
    return listPendingNodeActions(nodeId);
  }
  const pending = prunePendingNodeActions(nodeId, Date.now());
  const idSet = new Set(ids);
  const remaining = pending.filter((entry) => !idSet.has(entry.id));
  if (remaining.length === 0) {
    pendingNodeActionsById.delete(nodeId);
    return [];
  }
  pendingNodeActionsById.set(nodeId, remaining);
  return remaining;
}

function toPendingParamsJSON(params: unknown): string | undefined {
  if (params === undefined) {
    return undefined;
  }
  try {
    return JSON.stringify(params);
  } catch {
    return undefined;
  }
}

export async function maybeWakeNodeWithApns(
  nodeId: string,
  opts?: { force?: boolean; wakeReason?: string },
): Promise<NodeWakeAttempt> {
  const state = nodeWakeById.get(nodeId) ?? { lastWakeAtMs: 0 };
  nodeWakeById.set(nodeId, state);
  if (state.inFlight) {
    return await state.inFlight;
  }

  const now = Date.now();
  const force = opts?.force === true;
  if (!force && state.lastWakeAtMs > 0 && now - state.lastWakeAtMs < NODE_WAKE_THROTTLE_MS) {
    return { available: true, throttled: true, path: "throttled", durationMs: 0 };
  }

  state.inFlight = (async () => {
    const startedAtMs = Date.now();
    const withDuration = (attempt: Omit<NodeWakeAttempt, "durationMs">): NodeWakeAttempt => ({
      ...attempt,
      durationMs: Math.max(0, Date.now() - startedAtMs),
    });

    try {
      const registration = await loadApnsRegistration(nodeId);
      if (!registration) {
        return withDuration({ available: false, throttled: false, path: "no-registration" });
      }
      let wakeResult;
      if (registration.transport === "relay") {
        const relay = resolveRelayNodePushConfig();
        if (!relay.ok) {
          return withDuration({
            available: false,
            throttled: false,
            path: "no-auth",
            apnsReason: relay.error,
          });
        }
        state.lastWakeAtMs = Date.now();
        wakeResult = await sendApnsBackgroundWake({
          registration,
          nodeId,
          wakeReason: opts?.wakeReason ?? "node.invoke",
          relayConfig: relay.relayConfig,
        });
      } else {
        const auth = await resolveDirectNodePushConfig();
        if (!auth.ok) {
          return withDuration({
            available: false,
            throttled: false,
            path: "no-auth",
            apnsReason: auth.error,
          });
        }
        state.lastWakeAtMs = Date.now();
        wakeResult = await sendApnsBackgroundWake({
          registration,
          nodeId,
          wakeReason: opts?.wakeReason ?? "node.invoke",
          auth: auth.auth,
        });
      }
      await clearStaleApnsRegistrationIfNeeded(registration, nodeId, wakeResult);
      if (!wakeResult.ok) {
        return withDuration({
          available: true,
          throttled: false,
          path: "send-error",
          apnsStatus: wakeResult.status,
          apnsReason: wakeResult.reason,
        });
      }
      return withDuration({
        available: true,
        throttled: false,
        path: "sent",
        apnsStatus: wakeResult.status,
        apnsReason: wakeResult.reason,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return withDuration({
        available: state.lastWakeAtMs > 0,
        throttled: false,
        path: "send-error",
        apnsReason: message,
      });
    }
  })();

  try {
    return await state.inFlight;
  } finally {
    state.inFlight = undefined;
  }
}

export async function maybeSendNodeWakeNudge(nodeId: string): Promise<NodeWakeNudgeAttempt> {
  const startedAtMs = Date.now();
  const withDuration = (
    attempt: Omit<NodeWakeNudgeAttempt, "durationMs">,
  ): NodeWakeNudgeAttempt => ({
    ...attempt,
    durationMs: Math.max(0, Date.now() - startedAtMs),
  });

  const lastNudgeAtMs = nodeWakeNudgeById.get(nodeId) ?? 0;
  if (lastNudgeAtMs > 0 && Date.now() - lastNudgeAtMs < NODE_WAKE_NUDGE_THROTTLE_MS) {
    return withDuration({ sent: false, throttled: true, reason: "throttled" });
  }

  const registration = await loadApnsRegistration(nodeId);
  if (!registration) {
    return withDuration({ sent: false, throttled: false, reason: "no-registration" });
  }
  try {
    let result;
    if (registration.transport === "relay") {
      const relay = resolveRelayNodePushConfig();
      if (!relay.ok) {
        return withDuration({
          sent: false,
          throttled: false,
          reason: "no-auth",
          apnsReason: relay.error,
        });
      }
      result = await sendApnsAlert({
        registration,
        nodeId,
        title: "OpenClaw needs a quick reopen",
        body: "Tap to reopen OpenClaw and restore the node connection.",
        relayConfig: relay.relayConfig,
      });
    } else {
      const auth = await resolveDirectNodePushConfig();
      if (!auth.ok) {
        return withDuration({
          sent: false,
          throttled: false,
          reason: "no-auth",
          apnsReason: auth.error,
        });
      }
      result = await sendApnsAlert({
        registration,
        nodeId,
        title: "OpenClaw needs a quick reopen",
        body: "Tap to reopen OpenClaw and restore the node connection.",
        auth: auth.auth,
      });
    }
    await clearStaleApnsRegistrationIfNeeded(registration, nodeId, result);
    if (!result.ok) {
      return withDuration({
        sent: false,
        throttled: false,
        reason: "apns-not-ok",
        apnsStatus: result.status,
        apnsReason: result.reason,
      });
    }
    nodeWakeNudgeById.set(nodeId, Date.now());
    return withDuration({
      sent: true,
      throttled: false,
      reason: "sent",
      apnsStatus: result.status,
      apnsReason: result.reason,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return withDuration({
      sent: false,
      throttled: false,
      reason: "send-error",
      apnsReason: message,
    });
  }
}

export async function waitForNodeReconnect(params: {
  nodeId: string;
  context: { nodeRegistry: { get: (nodeId: string) => unknown } };
  timeoutMs?: number;
  pollMs?: number;
}): Promise<boolean> {
  const timeoutMs = Math.max(250, params.timeoutMs ?? NODE_WAKE_RECONNECT_WAIT_MS);
  const pollMs = Math.max(50, params.pollMs ?? NODE_WAKE_RECONNECT_POLL_MS);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (params.context.nodeRegistry.get(params.nodeId)) {
      return true;
    }
    await delayMs(pollMs);
  }
  return Boolean(params.context.nodeRegistry.get(params.nodeId));
}

function buildNodeCommandRejectionHint(
  reason: string,
  command: string,
  node: { platform?: string } | undefined,
): string {
  const platform = node?.platform ?? "unknown";
  if (reason === "command not declared by node") {
    return `node command not allowed: the node (platform: ${platform}) does not support "${command}"`;
  }
  if (reason === "command not allowlisted") {
    return `node command not allowed: "${command}" is not in the allowlist for platform "${platform}"`;
  }
  if (reason === "node did not declare commands") {
    return "node command not allowed: the node did not declare any supported commands";
  }
  return `node command not allowed: ${reason}`;
}

function resolveClientNodeId(
  client: { connect?: { device?: { id?: string }; client?: { id?: string } } } | null,
): string | null {
  const nodeId = client?.connect?.device?.id ?? client?.connect?.client?.id ?? "";
  const trimmed = nodeId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildNodePendingPull(params: {
  client: GatewayClient | null;
}) {
  const trimmedNodeId = resolveClientNodeId(params.client);
  if (!trimmedNodeId) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "nodeId required");
  }

  const pending = resolveAllowedPendingNodeActions({ nodeId: trimmedNodeId, client: params.client });
  return {
    nodeId: trimmedNodeId,
    actions: pending.map((entry) => ({
      id: entry.id,
      command: entry.command,
      paramsJSON: entry.paramsJSON ?? null,
      enqueuedAtMs: entry.enqueuedAtMs,
    })),
  };
}

export function buildNodePendingAck(params: {
  client: GatewayClient | null;
  ids: unknown[];
}) {
  const trimmedNodeId = resolveClientNodeId(params.client);
  if (!trimmedNodeId) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "nodeId required");
  }
  const ackIds = Array.from(new Set(params.ids.map((value) => String(value ?? "").trim()).filter(Boolean)));
  const remaining = ackPendingNodeActions(trimmedNodeId, ackIds);
  return {
    nodeId: trimmedNodeId,
    ackedIds: ackIds,
    remainingCount: remaining.length,
  };
}

export async function buildNodeInvoke(params: {
  request: {
    nodeId: string;
    command: string;
    params?: unknown;
    timeoutMs?: number;
    idempotencyKey: string;
  };
  context: GatewayRequestContext;
  client: GatewayClient | null;
  reqId: string;
}) {
  const p = params.request;
  const nodeId = String(p.nodeId ?? "").trim();
  const command = String(p.command ?? "").trim();
  if (!nodeId || !command) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "nodeId and command required");
  }
  if (command === "system.execApprovals.get" || command === "system.execApprovals.set") {
    throw errorShape(
      ErrorCodes.INVALID_REQUEST,
      "node.invoke does not allow system.execApprovals.*; use exec.approvals.node.*",
      { details: { command } },
    );
  }

  let nodeSession = params.context.nodeRegistry.get(nodeId);
  if (!nodeSession) {
    const wakeReqId = params.reqId;
    const wakeFlowStartedAtMs = Date.now();
    params.context.logGateway.info(`node wake start node=${nodeId} req=${wakeReqId} command=${command}`);
    const wake = await maybeWakeNodeWithApns(nodeId);
    params.context.logGateway.info(
      `node wake stage=wake1 node=${nodeId} req=${wakeReqId} available=${wake.available} throttled=${wake.throttled} path=${wake.path} durationMs=${wake.durationMs} apnsStatus=${wake.apnsStatus ?? -1} apnsReason=${wake.apnsReason ?? "-"}`,
    );
    if (wake.available) {
      const waitStartedAtMs = Date.now();
      const waitTimeoutMs = NODE_WAKE_RECONNECT_WAIT_MS;
      const reconnected = await waitForNodeReconnect({ nodeId, context: params.context, timeoutMs: waitTimeoutMs });
      const waitDurationMs = Math.max(0, Date.now() - waitStartedAtMs);
      params.context.logGateway.info(
        `node wake stage=wait1 node=${nodeId} req=${wakeReqId} reconnected=${reconnected} timeoutMs=${waitTimeoutMs} durationMs=${waitDurationMs}`,
      );
    }
    nodeSession = params.context.nodeRegistry.get(nodeId);
    if (!nodeSession && wake.available) {
      const retryWake = await maybeWakeNodeWithApns(nodeId, { force: true });
      params.context.logGateway.info(
        `node wake stage=wake2 node=${nodeId} req=${wakeReqId} force=true available=${retryWake.available} throttled=${retryWake.throttled} path=${retryWake.path} durationMs=${retryWake.durationMs} apnsStatus=${retryWake.apnsStatus ?? -1} apnsReason=${retryWake.apnsReason ?? "-"}`,
      );
      if (retryWake.available) {
        const waitStartedAtMs = Date.now();
        const waitTimeoutMs = NODE_WAKE_RECONNECT_RETRY_WAIT_MS;
        const reconnected = await waitForNodeReconnect({ nodeId, context: params.context, timeoutMs: waitTimeoutMs });
        const waitDurationMs = Math.max(0, Date.now() - waitStartedAtMs);
        params.context.logGateway.info(
          `node wake stage=wait2 node=${nodeId} req=${wakeReqId} reconnected=${reconnected} timeoutMs=${waitTimeoutMs} durationMs=${waitDurationMs}`,
        );
      }
      nodeSession = params.context.nodeRegistry.get(nodeId);
    }
    if (!nodeSession) {
      const totalDurationMs = Math.max(0, Date.now() - wakeFlowStartedAtMs);
      const nudge = await maybeSendNodeWakeNudge(nodeId);
      params.context.logGateway.info(
        `node wake nudge node=${nodeId} req=${wakeReqId} sent=${nudge.sent} throttled=${nudge.throttled} reason=${nudge.reason} durationMs=${nudge.durationMs} apnsStatus=${nudge.apnsStatus ?? -1} apnsReason=${nudge.apnsReason ?? "-"}`,
      );
      params.context.logGateway.warn(
        `node wake done node=${nodeId} req=${wakeReqId} connected=false reason=not_connected totalMs=${totalDurationMs}`,
      );
      throw errorShape(ErrorCodes.UNAVAILABLE, "node not connected", {
        details: { code: "NOT_CONNECTED" },
      });
    }

    const totalDurationMs = Math.max(0, Date.now() - wakeFlowStartedAtMs);
    params.context.logGateway.info(
      `node wake done node=${nodeId} req=${wakeReqId} connected=true totalMs=${totalDurationMs}`,
    );
  }

  const cfg = loadConfig();
  const allowlist = resolveNodeCommandAllowlist(cfg, nodeSession);
  const allowed = isNodeCommandAllowed({
    command,
    declaredCommands: nodeSession.commands,
    allowlist,
  });
  if (!allowed.ok) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, buildNodeCommandRejectionHint(allowed.reason, command, nodeSession), {
      details: { reason: allowed.reason, command },
    });
  }

  const forwardedParams = await sanitizeNodeInvokeParamsForForwarding({
    nodeId,
    command,
    rawParams: p.params,
    client: params.client,
    execApprovalManager: params.context.execApprovalManager,
  });
  if (!forwardedParams.ok) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, forwardedParams.message, {
      details: forwardedParams.details ?? null,
    });
  }

  const res = await params.context.nodeRegistry.invoke({
    nodeId,
    command,
    params: forwardedParams.params,
    timeoutMs: p.timeoutMs,
    idempotencyKey: p.idempotencyKey,
  });
  if (!res.ok) {
    if (
      shouldQueueAsPendingForegroundAction({
        platform: nodeSession.platform,
        command,
        error: res.error,
      })
    ) {
      const paramsJSON = toPendingParamsJSON(forwardedParams.params);
      const queued = enqueuePendingNodeAction({
        nodeId,
        command,
        paramsJSON,
        idempotencyKey: p.idempotencyKey,
      });
      const wake = await maybeWakeNodeWithApns(nodeId);
      params.context.logGateway.info(
        `node pending queued node=${nodeId} req=${params.reqId} command=${command} queuedId=${queued.id} wakePath=${wake.path} wakeAvailable=${wake.available}`,
      );
      throw errorShape(
        ErrorCodes.UNAVAILABLE,
        "node command queued until iOS returns to foreground",
        {
          retryable: true,
          details: {
            code: "QUEUED_UNTIL_FOREGROUND",
            queuedActionId: queued.id,
            nodeId,
            command,
            wake: {
              path: wake.path,
              available: wake.available,
              throttled: wake.throttled,
              apnsStatus: wake.apnsStatus,
              apnsReason: wake.apnsReason,
            },
            nodeError: res.error ?? null,
          },
        },
      );
    }
    return { ok: false as const, invokeError: res };
  }

  const payload = res.payloadJSON ? safeParseJson(res.payloadJSON) : res.payload;
  return {
    ok: true as const,
    payload: {
      ok: true,
      nodeId,
      command,
      payload,
      payloadJSON: res.payloadJSON ?? null,
    },
  };
}

export async function buildNodeEvent(params: {
  request: { event: string; payload?: unknown; payloadJSON?: string | null };
  context: GatewayRequestContext;
  client: GatewayClient | null;
}) {
  const p = params.request;
  const payloadJSON =
    typeof p.payloadJSON === "string"
      ? p.payloadJSON
      : p.payload !== undefined
        ? JSON.stringify(p.payload)
        : null;
  const { handleNodeEvent } = await import("../../gateway/server-node-events.js");
  const nodeId = params.client?.connect?.device?.id ?? params.client?.connect?.client?.id ?? "node";
  const nodeContext = {
    deps: params.context.deps,
    broadcast: params.context.broadcast,
    nodeSendToSession: params.context.nodeSendToSession,
    nodeSubscribe: params.context.nodeSubscribe,
    nodeUnsubscribe: params.context.nodeUnsubscribe,
    broadcastVoiceWakeChanged: params.context.broadcastVoiceWakeChanged,
    addChatRun: params.context.addChatRun,
    removeChatRun: params.context.removeChatRun,
    chatAbortControllers: params.context.chatAbortControllers,
    chatAbortedRuns: params.context.chatAbortedRuns,
    chatRunBuffers: params.context.chatRunBuffers,
    chatDeltaSentAt: params.context.chatDeltaSentAt,
    dedupe: params.context.dedupe,
    agentRunSeq: params.context.agentRunSeq,
    getHealthCache: params.context.getHealthCache,
    refreshHealthSnapshot: params.context.refreshHealthSnapshot,
    loadGatewayModelCatalog: params.context.loadGatewayModelCatalog,
    logGateway: { warn: params.context.logGateway.warn },
  };
  await handleNodeEvent(nodeContext, nodeId, {
    event: p.event,
    payloadJSON,
  });
  return { ok: true };
}

function normalizeNodeInvokeResultParams(params: unknown): unknown {
  if (!params || typeof params !== "object") {
    return params;
  }
  const raw = params as Record<string, unknown>;
  const normalized: Record<string, unknown> = { ...raw };
  if (normalized.payloadJSON === null) {
    delete normalized.payloadJSON;
  } else if (normalized.payloadJSON !== undefined && typeof normalized.payloadJSON !== "string") {
    if (normalized.payload === undefined) {
      normalized.payload = normalized.payloadJSON;
    }
    delete normalized.payloadJSON;
  }
  if (normalized.error === null) {
    delete normalized.error;
  }
  return normalized;
}

export const handleNodeInvokeResult: GatewayRequestHandler = async ({
  params,
  respond,
  context,
  client,
}) => {
  const normalizedParams = normalizeNodeInvokeResultParams(params);
  if (!validateNodeInvokeResultParams(normalizedParams)) {
    respondInvalidParams({
      respond,
      method: "node.invoke.result",
      validator: validateNodeInvokeResultParams,
    });
    return;
  }
  const p = normalizedParams as {
    id: string;
    nodeId: string;
    ok: boolean;
    payload?: unknown;
    payloadJSON?: string | null;
    error?: { code?: string; message?: string } | null;
  };
  const callerNodeId = client?.connect?.device?.id ?? client?.connect?.client?.id;
  if (callerNodeId && callerNodeId !== p.nodeId) {
    respond(false, undefined, errorShape(ErrorCodes.INVALID_REQUEST, "nodeId mismatch"));
    return;
  }
  const ok = context.nodeRegistry.handleInvokeResult({
    id: p.id,
    nodeId: p.nodeId,
    ok: p.ok,
    payload: p.payload,
    payloadJSON: p.payloadJSON ?? null,
    error: p.error ?? null,
  });
  if (!ok) {
    context.logGateway.debug(`late invoke result ignored: id=${p.id} node=${p.nodeId}`);
    respond(true, { ok: true, ignored: true }, undefined);
    return;
  }
  respond(true, { ok: true }, undefined);
};
