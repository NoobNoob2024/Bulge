/**
 * OpenClaw Integration Surface
 * 
 * Layer 2: Function
 * 
 * This module provides the integration layer between OpenClaw Gateway
 * and Tanther Core. It contains the business logic that was previously
 * in src/gateway/system-run-approval-authority.ts.
 * 
 * Migration: This file was extracted from gateway/system-run-approval-authority.ts
 * to decouple OpenClaw-specific integration from Tanther core orchestration.
 */

import {
  DEFAULT_EXEC_APPROVAL_TIMEOUT_MS,
  type ExecApprovalDecision,
} from "./exec-approvals-storage.js";
import { buildSystemRunApprovalBinding } from "./system-run-binding.js";
import {
  resolveSystemRunApprovalRequestContext,
  resolveSystemRunApprovalRuntimeContext,
} from "./system-run-context.js";
import { sanitizeExecApprovalDisplayText } from "./exec-approval-command-display.js";
import type { TantherApprovalTransportGrant } from "../../../core/tanther/tanther-openclaw-contracts.js";
import type { ExecAuthorityRecord } from "../../../core/tanther/exec-authority.js";
import type { SystemRunApprovalPlan } from "../../../core/tanther/tanther-openclaw-contracts.js";
import {
  initializeApprovalAuthority,
  resolveApprovalDecision,
  validateApprovalForRuntime,
  consumeApprovalForExecution,
  buildExecApprovalRequest,
  validateApprovalRequestContext,
  type ApprovalAuthorityFailure,
  type ApprovalAuthoritySuccess,
} from "./approval-orchestration.js";
import {
  type ExecApprovalRecord,
  type ExecApprovalIdLookupResult,
  type ExecApprovalManager,
} from "./approval-manager.js";

// ============================================================================
// Types
// ============================================================================

export type GatewayApprovalClientContext = {
  connId?: string | null;
  deviceId?: string | null;
  clientId?: string | null;
  displayName?: string | null;
};

export type PreparedExecApprovalRequest = {
  explicitId: string | null;
  timeoutMs: number;
  twoPhase: boolean;
  request: ExecApprovalRecord["request"];
};

export type ExecApprovalSnapshotLookup = Pick<ExecApprovalManager, "getSnapshot">;

// ============================================================================
// Helpers
// ============================================================================

function normalizeTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

// ============================================================================
// Request Preparation
// ============================================================================

/**
 * Prepare execution approval request.
 * 
 * Transforms OpenClaw request format to Tanther format.
 * This was previously in gateway/system-run-approval-authority.ts
 */
export function prepareExecApprovalRequest(params: {
  id?: string;
  command: string;
  commandArgv?: string[];
  env?: Record<string, string>;
  cwd?: string;
  systemRunPlan?: unknown;
  nodeId?: string;
  host?: string;
  security?: string;
  ask?: string;
  agentId?: string;
  resolvedPath?: string;
  sessionKey?: string;
  turnSourceChannel?: string;
  turnSourceTo?: string;
  turnSourceAccountId?: string;
  turnSourceThreadId?: string | number;
  timeoutMs?: number;
  twoPhase?: boolean;
}): ApprovalAuthoritySuccess<PreparedExecApprovalRequest> | ApprovalAuthorityFailure {
  const twoPhase = params.twoPhase === true;
  const timeoutMs =
    typeof params.timeoutMs === "number" ? params.timeoutMs : DEFAULT_EXEC_APPROVAL_TIMEOUT_MS;
  const explicitId = normalizeTrimmedString(params.id);
  const host = normalizeTrimmedString(params.host) ?? "";
  const nodeId = normalizeTrimmedString(params.nodeId) ?? "";

  const approvalContext = resolveSystemRunApprovalRequestContext({
    host,
    command: params.command,
    commandArgv: params.commandArgv,
    systemRunPlan: params.systemRunPlan,
    cwd: params.cwd,
    agentId: params.agentId,
    sessionKey: params.sessionKey,
  });

  // Validate using Function layer
  const validationErrors = validateApprovalRequestContext({
    command: approvalContext.commandText,
    commandPreview: approvalContext.commandPreview,
    commandArgv: approvalContext.commandArgv,
    cwd: approvalContext.cwd,
    agentId: approvalContext.agentId,
    sessionKey: approvalContext.sessionKey,
    nodeId,
    host,
    security: normalizeTrimmedString(params.security) ?? "",
    ask: normalizeTrimmedString(params.ask) ?? "",
    systemRunPlan: approvalContext.plan,
  });

  if (validationErrors) {
    const firstError = validationErrors[0];
    return {
      ok: false,
      code: "INVALID_REQUEST",
      message: `${firstError.field}: ${firstError.message}`,
    };
  }

  // Build system run binding (OpenClaw-specific)
  const systemRunBinding =
    host === "node"
      ? buildSystemRunApprovalBinding({
          argv: approvalContext.commandArgv,
          cwd: approvalContext.cwd,
          agentId: approvalContext.agentId,
          sessionKey: approvalContext.sessionKey,
          env: params.env,
        })
      : null;

  // Build request using Function layer
  const execRequest = buildExecApprovalRequest({
    context: {
      command: sanitizeExecApprovalDisplayText(approvalContext.commandText),
      commandPreview:
        host === "node" || !approvalContext.commandPreview
          ? undefined
          : sanitizeExecApprovalDisplayText(approvalContext.commandPreview),
      commandArgv: host === "node" ? undefined : approvalContext.commandArgv,
      cwd: approvalContext.cwd ?? null,
      agentId: approvalContext.agentId ?? null,
      sessionKey: approvalContext.sessionKey ?? null,
      nodeId: host === "node" ? nodeId : null,
      host,
      security: normalizeTrimmedString(params.security)!,
      ask: normalizeTrimmedString(params.ask)!,
      systemRunPlan: approvalContext.plan,
      resolvedPath: normalizeTrimmedString(params.resolvedPath),
      turnSourceChannel: normalizeTrimmedString(params.turnSourceChannel),
      turnSourceTo: normalizeTrimmedString(params.turnSourceTo),
      turnSourceAccountId: normalizeTrimmedString(params.turnSourceAccountId),
      turnSourceThreadId: params.turnSourceThreadId ?? null,
    },
    systemRunBinding: systemRunBinding
      ? {
          envKeys: systemRunBinding.envKeys,
          binding: systemRunBinding.binding,
        }
      : null,
  });

  return {
    ok: true,
    value: {
      explicitId,
      timeoutMs,
      twoPhase,
      request: execRequest,
    },
  };
}

// ============================================================================
// Approval Initialization
// ============================================================================

/**
 * Initialize execution approval authority.
 * 
 * Migrated from gateway/system-run-approval-authority.ts
 */
export async function initializeExecApprovalAuthority(params: {
  manager: ExecApprovalManager;
  prepared: PreparedExecApprovalRequest;
  requester: GatewayApprovalClientContext;
}): Promise<
  | ApprovalAuthoritySuccess<{
      record: ExecApprovalRecord;
      decisionPromise: Promise<ExecApprovalDecision | null>;
    }>
  | ApprovalAuthorityFailure
> {
  if (params.prepared.explicitId && params.manager.getSnapshot(params.prepared.explicitId)) {
    return { ok: false, code: "INVALID_REQUEST", message: "approval id already pending" };
  }

  const record = params.manager.create(
    params.prepared.request,
    params.prepared.timeoutMs,
    params.prepared.explicitId,
  );

  try {
    const { authority } = await initializeApprovalAuthority({
      approvalId: record.id,
      request: record.request,
      requesterConnId: params.requester.connId,
      requesterDeviceId: params.requester.deviceId,
      requesterClientId: params.requester.clientId,
    });

    record.authority = authority;
  } catch (err) {
    return {
      ok: false,
      code: "UNAVAILABLE",
      message: `tanther authority init failed: ${String(err)}`,
    };
  }

  record.requestedByConnId = params.requester.connId ?? null;
  record.requestedByDeviceId = params.requester.deviceId ?? null;
  record.requestedByClientId = params.requester.clientId ?? null;

  try {
    const decisionPromise = params.manager.register(record, params.prepared.timeoutMs);
    return { ok: true, value: { record, decisionPromise } };
  } catch (err) {
    return {
      ok: false,
      code: "INVALID_REQUEST",
      message: `registration failed: ${String(err)}`,
    };
  }
}

// ============================================================================
// Decision Resolution
// ============================================================================

/**
 * Resolve execution approval authority decision.
 * 
 * Migrated from gateway/system-run-approval-authority.ts
 */
export async function resolveExecApprovalAuthorityDecision(params: {
  manager: ExecApprovalManager;
  approvalIdInput: string;
  decision: ExecApprovalDecision;
  resolvedBy?: string | null;
}): Promise<
  | ApprovalAuthoritySuccess<{ approvalId: string; snapshot: ExecApprovalRecord | null }>
  | ApprovalAuthorityFailure
> {
  const resolvedId: ExecApprovalIdLookupResult = params.manager.lookupPendingId(
    params.approvalIdInput,
  );

  if (resolvedId.kind === "none") {
    return { ok: false, code: "APPROVAL_EXPIRED", message: "unknown or expired approval id" };
  }

  if (resolvedId.kind === "ambiguous") {
    const candidates = resolvedId.ids.slice(0, 3).join(", ");
    const remainder = resolvedId.ids.length > 3 ? ` (+${resolvedId.ids.length - 3} more)` : "";
    return {
      ok: false,
      code: "INVALID_REQUEST",
      message: `ambiguous approval id prefix; matches: ${candidates}${remainder}. Use the full id.`,
    };
  }

  const approvalId = resolvedId.id;
  const snapshot = params.manager.getSnapshot(approvalId);

  if (snapshot?.authority) {
    try {
      const { resolvedAuthority } = await resolveApprovalDecision({
        authority: snapshot.authority,
        approvalId,
        decision: params.decision,
        resolvedBy: params.resolvedBy ?? null,
      });
      snapshot.authority = resolvedAuthority;
    } catch (err) {
      return {
        ok: false,
        code: "UNAVAILABLE",
        message: `tanther authority resolve failed: ${String(err)}`,
      };
    }
  }

  if (!params.manager.resolve(approvalId)) {
    return { ok: false, code: "APPROVAL_EXPIRED", message: "unknown or expired approval id" };
  }

  return { ok: true, value: { approvalId, snapshot } };
}

// ============================================================================
// Transport Resolution
// ============================================================================

/**
 * Resolve system run approval transport.
 * 
 * Migrated from gateway/system-run-approval-authority.ts
 */
export async function resolveSystemRunApprovalTransport(params: {
  nodeId?: string | null;
  runId: string;
  command?: unknown;
  rawCommand?: unknown;
  cwd?: unknown;
  agentId?: unknown;
  sessionKey?: unknown;
  env?: Record<string, string> | undefined;
  client: {
    connId?: string | null;
    connect?: { device?: { id?: string | null } | null } | null;
  } | null;
  manager: ExecApprovalSnapshotLookup;
}): Promise<
  | ApprovalAuthoritySuccess<{
      runtimeContext: {
        plan: SystemRunApprovalPlan | null;
        argv: string[];
        cwd: string | null;
        agentId: string | null;
        sessionKey: string | null;
        commandText: string;
      };
      grant: TantherApprovalTransportGrant<ExecAuthorityRecord>;
    }>
  | ApprovalAuthorityFailure
> {
  const snapshot = params.manager.getSnapshot(params.runId);
  if (!snapshot) {
    return {
      ok: false,
      code: "APPROVAL_EXPIRED",
      message: "unknown or expired approval id",
      details: { runId: params.runId },
    };
  }

  const targetNodeId = normalizeTrimmedString(params.nodeId);
  if (!targetNodeId) {
    return {
      ok: false,
      code: "MISSING_NODE_ID",
      message: "node.invoke requires nodeId",
      details: { runId: params.runId },
    };
  }

  const runtimeContext = resolveSystemRunApprovalRuntimeContext({
    plan: snapshot.request.systemRunPlan ?? null,
    command: params.command,
    rawCommand: params.rawCommand,
    cwd: params.cwd,
    agentId: params.agentId,
    sessionKey: params.sessionKey,
  });

  if (!runtimeContext.ok) {
    return {
      ok: false,
      code: "INVALID_REQUEST",
      message: runtimeContext.message,
      details: runtimeContext.details,
    };
  }

  // Validate approval for runtime using Function layer
  const validation = await validateApprovalForRuntime({
    approvalId: params.runId,
    authority: snapshot.authority ?? undefined,
    request: snapshot.request,
    runtime: {
      nodeId: targetNodeId,
      connId: params.client?.connId ?? null,
      deviceId: params.client?.connect?.device?.id ?? null,
      argv: runtimeContext.argv,
      cwd: runtimeContext.cwd ?? null,
      agentId: runtimeContext.agentId ?? null,
      sessionKey: runtimeContext.sessionKey ?? null,
      env: params.env ?? null,
    },
  });

  if (!validation.ok) {
    return {
      ok: false,
      code: validation.code,
      message: validation.message,
      details: { runId: params.runId, ...validation.details },
    };
  }

  const authoritativeDecision = snapshot.authority?.resolution?.decision ?? null;

  // Handle "allow-once" - requires consumption
  if (authoritativeDecision === "allow-once") {
    const authority = snapshot.authority;
    if (!authority) {
      return {
        ok: false,
        code: "APPROVAL_AUTHORITY_MISSING",
        message: "approval authority missing",
        details: { runId: params.runId },
      };
    }

    const consume = await consumeApprovalForExecution({
      approvalId: params.runId,
      authority,
      request: snapshot.request,
      runId: params.runId,
    });

    if (!consume.ok) {
      return {
        ok: false,
        code: consume.code,
        message: consume.message,
        details: { runId: params.runId, ...consume.details },
      };
    }

    snapshot.authority = consume.value.consumedAuthority;

    return {
      ok: true,
      value: {
        runtimeContext: {
          plan: runtimeContext.plan,
          argv: runtimeContext.argv,
          cwd: runtimeContext.cwd ?? null,
          agentId: runtimeContext.agentId ?? null,
          sessionKey: runtimeContext.sessionKey ?? null,
          commandText: runtimeContext.commandText,
        },
        grant: {
          approved: true,
          approvalDecision: "allow-once",
          approvalAuthority: consume.value.consumedAuthority,
          approvalRequest: snapshot.request,
        },
      },
    };
  }

  // Handle "allow-always"
  if (authoritativeDecision === "allow-always") {
    const authority = snapshot.authority ?? null;
    if (!authority) {
      return {
        ok: false,
        code: "APPROVAL_AUTHORITY_MISSING",
        message: "approval authority missing",
        details: { runId: params.runId },
      };
    }

    return {
      ok: true,
      value: {
        runtimeContext: {
          plan: runtimeContext.plan,
          argv: runtimeContext.argv,
          cwd: runtimeContext.cwd ?? null,
          agentId: runtimeContext.agentId ?? null,
          sessionKey: runtimeContext.sessionKey ?? null,
          commandText: runtimeContext.commandText,
        },
        grant: {
          approved: true,
          approvalDecision: "allow-always",
          approvalAuthority: authority,
          approvalRequest: snapshot.request,
        },
      },
    };
  }

  return {
    ok: false,
    code: "APPROVAL_REQUIRED",
    message: "approval required",
    details: { runId: params.runId },
  };
}
