/**
 * Approval Orchestration Surface
 * 
 * Layer 2: Function
 * 
 * Provides the core orchestration logic for execution approval workflows.
 * This module contains the business logic that was previously in
 * src/gateway/system-run-approval-authority.ts, decoupled from
 * OpenClaw-specific infrastructure.
 * 
 * Architecture:
 * - This module: Core orchestration logic
 * - Gateway adapter: OpenClaw infra integration
 * - Dependencies: core/tanther (downward only)
 */

import {
  initExecApprovalAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  consumeExecApprovalAuthority,
  type ExecAuthorityRecord,
  type ExecApprovalRequest,
} from "../../../core/tanther/index.js";

// ============================================================================
// Types
// ============================================================================

export type ApprovalAuthorityFailure = {
  ok: false;
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

export type ApprovalAuthoritySuccess<T> = {
  ok: true;
  value: T;
};

export type ApprovalOrchestrationResult<T> =
  | ApprovalAuthoritySuccess<T>
  | ApprovalAuthorityFailure;

export interface ApprovalRequestContext {
  command: string;
  commandPreview?: string | null;
  commandArgv?: string[];
  cwd?: string | null;
  agentId?: string | null;
  sessionKey?: string | null;
  nodeId?: string | null;
  host: string;
  security: string;
  ask: string;
  systemRunPlan?: unknown;
  resolvedPath?: string | null;
  turnSourceChannel?: string | null;
  turnSourceTo?: string | null;
  turnSourceAccountId?: string | null;
  turnSourceThreadId?: string | number | null;
}

export interface RuntimeContext {
  nodeId: string;
  connId?: string | null;
  deviceId?: string | null;
  argv: string[];
  cwd?: string | null;
  agentId?: string | null;
  sessionKey?: string | null;
  env?: Record<string, string> | null;
}

export type ApprovalTransportGrant = {
  approved: true;
  approvalDecision: "allow-once" | "allow-always";
  approvalAuthority: ExecAuthorityRecord;
  approvalRequest: ExecApprovalRequest;
};

// ============================================================================
// Validation Helpers
// ============================================================================

function normalizeTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

// ============================================================================
// Core Orchestration Functions
// ============================================================================

/**
 * Initialize execution approval authority.
 * 
 * This is the core orchestration that:
 * 1. Creates the approval record
 * 2. Initializes Tanther authority
 * 3. Registers with the approval manager
 */
export async function initializeApprovalAuthority(params: {
  approvalId: string;
  request: ExecApprovalRequest;
  requesterConnId?: string | null;
  requesterDeviceId?: string | null;
  requesterClientId?: string | null;
}): Promise<{
  authority: ExecAuthorityRecord;
  requestedByConnId: string | null;
  requestedByDeviceId: string | null;
  requestedByClientId: string | null;
}> {
  const {
    approvalId,
    request,
    requesterConnId,
    requesterDeviceId,
    requesterClientId,
  } = params;

  // Initialize Tanther authority
  const authority = await initExecApprovalAuthority({
    approvalId,
    request,
  });

  return {
    authority,
    requestedByConnId: requesterConnId ?? null,
    requestedByDeviceId: requesterDeviceId ?? null,
    requestedByClientId: requesterClientId ?? null,
  };
}

/**
 * Resolve an approval decision.
 * 
 * Core orchestration for resolving approval decisions with Tanther authority.
 */
export async function resolveApprovalDecision(params: {
  authority: ExecAuthorityRecord;
  approvalId: string;
  decision: "allow-once" | "allow-always" | "deny";
  resolvedBy?: string | null;
}): Promise<{
  resolvedAuthority: ExecAuthorityRecord;
}> {
  const { authority, approvalId, decision, resolvedBy } = params;

  const resolvedAuthority = await resolveExecApprovalAuthority({
    authority,
    approvalId,
    decision,
    resolvedBy: resolvedBy ?? null,
  });

  return { resolvedAuthority };
}

/**
 * Match approval authority with runtime context.
 * 
 * Validates that the approval is valid for the given runtime context.
 */
export async function validateApprovalForRuntime(params: {
  approvalId: string;
  authority?: ExecAuthorityRecord;
  request: ExecApprovalRequest;
  runtime: RuntimeContext;
}): Promise<ApprovalOrchestrationResult<void>> {
  const { approvalId, authority, request, runtime } = params;

  const match = await matchExecApprovalAuthority({
    approvalId,
    authority,
    request,
    runtime: {
      nodeId: runtime.nodeId,
      connId: runtime.connId ?? null,
      deviceId: runtime.deviceId ?? null,
      argv: runtime.argv,
      cwd: runtime.cwd ?? null,
      agentId: runtime.agentId ?? null,
      sessionKey: runtime.sessionKey ?? null,
      env: runtime.env ?? null,
    },
  });

  if (!match.ok) {
    return {
      ok: false,
      code: match.code,
      message: match.message,
      details: match.details,
    };
  }

  return { ok: true, value: undefined };
}

/**
 * Consume approval for execution.
 * 
 * Marks the approval as consumed (for "allow-once" decisions).
 */
export async function consumeApprovalForExecution(params: {
  approvalId: string;
  authority: ExecAuthorityRecord;
  request: ExecApprovalRequest;
  runId: string;
}): Promise<ApprovalOrchestrationResult<{ consumedAuthority: ExecAuthorityRecord }>> {
  const { approvalId, authority, request, runId } = params;

  const consume = await consumeExecApprovalAuthority({
    approvalId,
    authority,
    request,
    runId,
  });

  if (!consume.ok) {
    return {
      ok: false,
      code: consume.code,
      message: consume.message,
      details: consume.details,
    };
  }

  return {
    ok: true,
    value: { consumedAuthority: consume.authority },
  };
}

/**
 * Resolve approval transport grant.
 * 
 * Core orchestration for determining the transport grant based on
 * the authoritative decision.
 */
export function resolveTransportGrant(params: {
  authority: ExecAuthorityRecord | null | undefined;
  request: ExecApprovalRequest;
}): ApprovalOrchestrationResult<ApprovalTransportGrant> {
  const { authority, request } = params;

  if (!authority) {
    return {
      ok: false,
      code: "APPROVAL_AUTHORITY_MISSING",
      message: "approval authority missing",
    };
  }

  const authoritativeDecision = authority.resolution?.decision ?? null;

  if (authoritativeDecision === "allow-always") {
    return {
      ok: true,
      value: {
        approved: true,
        approvalDecision: "allow-always",
        approvalAuthority: authority,
        approvalRequest: request,
      },
    };
  }

  // "allow-once" requires consumption - caller must handle
  return {
    ok: false,
    code: "APPROVAL_REQUIRED",
    message: "approval must be consumed for allow-once",
  };
}

// ============================================================================
// Request Building
// ============================================================================

/**
 * Build an ExecApprovalRequest from approval context.
 * 
 * This is a pure function that transforms the context into the
 * canonical request format for Tanther Core.
 */
export function buildExecApprovalRequest(params: {
  context: ApprovalRequestContext;
  systemRunBinding: {
    envKeys?: string[];
    binding?: import("../../../core/tanther/tanther-openclaw-contracts.js").SystemRunApprovalBinding;
  } | null;
}): ExecApprovalRequest {
  const { context, systemRunBinding } = params;

  return {
    command: context.command,
    commandPreview: context.commandPreview ?? null,
    commandArgv: context.commandArgv,
    envKeys: systemRunBinding?.envKeys,
    systemRunBinding: systemRunBinding?.binding ?? null,
    systemRunPlan:
      (context.systemRunPlan as import("../../../core/tanther/tanther-openclaw-contracts.js").SystemRunApprovalPlan | null | undefined) ??
      null,
    cwd: context.cwd ?? null,
    nodeId: context.nodeId ?? null,
    host: context.host,
    security: context.security,
    ask: context.ask,
    agentId: context.agentId ?? null,
    resolvedPath: context.resolvedPath ?? null,
    sessionKey: context.sessionKey ?? null,
  };
}

/**
 * Validate approval request context.
 * 
 * Returns validation errors or null if valid.
 */
export function validateApprovalRequestContext(
  context: ApprovalRequestContext,
): { field: string; message: string }[] | null {
  const errors: { field: string; message: string }[] = [];

  if (!normalizeTrimmedString(context.host)) {
    errors.push({ field: "host", message: "host is required" });
  }

  if (!normalizeTrimmedString(context.command)) {
    errors.push({ field: "command", message: "command is required" });
  }

  if (!normalizeTrimmedString(context.security)) {
    errors.push({ field: "security", message: "security is required" });
  }

  if (!normalizeTrimmedString(context.ask)) {
    errors.push({ field: "ask", message: "ask is required" });
  }

  if (context.host === "node" && !context.nodeId) {
    errors.push({ field: "nodeId", message: "nodeId is required for host=node" });
  }

  return errors.length > 0 ? errors : null;
}
