/**
 * Exec Denied Surface
 * 
 * Layer 2: Function
 * 
 * Error building for exec denial scenarios.
 * Migrated from infra/exec-denied-surface.ts
 */

export type ExecDeniedSurfaceStatus =
  | "user-denied"
  | "approval-required"
  | "approval-expired"
  | "invalid-approval-decision"
  | "allowlist-miss"
  | "security-deny"
  | "allowlist-plan-unavailable";

type ExecDeniedTransportStatus =
  | "denied"
  | "approval-required"
  | "expired"
  | "invalid-request"
  | "blocked";

type ExecDeniedSurfaceCode =
  | "USER_DENIED"
  | "APPROVAL_REQUIRED"
  | "APPROVAL_EXPIRED"
  | "INVALID_APPROVAL_DECISION"
  | "ALLOWLIST_MISS"
  | "SECURITY_DENY"
  | "ALLOWLIST_PLAN_UNAVAILABLE";

function buildStructuredExecDeniedError(params: {
  message: string;
  transportStatus: ExecDeniedTransportStatus;
  code: ExecDeniedSurfaceCode;
}): Error {
  const error = new Error(params.message) as Error & {
    code?: string;
    status?: string;
    details?: { code: string; status: string };
  };
  error.code = params.code;
  error.status = params.transportStatus;
  error.details = { code: params.code, status: params.transportStatus };
  return error;
}

export function buildExecDeniedError(params: {
  status: ExecDeniedSurfaceStatus;
  host?: "gateway" | "node";
  reason?: string;
  approvalUiAvailable?: boolean;
}): Error {
  if (params.status === "user-denied") {
    return buildStructuredExecDeniedError({
      message: "exec denied: user denied",
      transportStatus: "denied",
      code: "USER_DENIED",
    });
  }
  if (params.status === "approval-required") {
    return buildStructuredExecDeniedError({
      message:
        params.approvalUiAvailable === false
          ? "exec denied: approval required (approval UI not available)"
          : "exec denied: approval required",
      transportStatus: "approval-required",
      code: "APPROVAL_REQUIRED",
    });
  }
  if (params.status === "approval-expired") {
    return buildStructuredExecDeniedError({
      message: "exec denied: approval timed out",
      transportStatus: "expired",
      code: "APPROVAL_EXPIRED",
    });
  }
  if (params.status === "invalid-approval-decision") {
    return buildStructuredExecDeniedError({
      message: "exec denied: invalid approval decision",
      transportStatus: "invalid-request",
      code: "INVALID_APPROVAL_DECISION",
    });
  }
  if (params.status === "allowlist-miss") {
    return buildStructuredExecDeniedError({
      message: "exec denied: allowlist miss",
      transportStatus: "blocked",
      code: "ALLOWLIST_MISS",
    });
  }
  if (params.status === "security-deny") {
    return buildStructuredExecDeniedError({
      message: `exec denied: host=${params.host ?? "node"} security=deny`,
      transportStatus: "denied",
      code: "SECURITY_DENY",
    });
  }
  return buildStructuredExecDeniedError({
    message: `exec denied: allowlist execution plan unavailable (${params.reason ?? "unknown"})`,
    transportStatus: "blocked",
    code: "ALLOWLIST_PLAN_UNAVAILABLE",
  });
}
