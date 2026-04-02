export type SurfaceAuthorityStatus =
  | "success"
  | "invalid-request"
  | "approval-required"
  | "denied"
  | "expired"
  | "blocked"
  | "recording-failed"
  | "unavailable";

export function normalizeSurfaceAuthorityStatus(params: {
  status?: string | null;
  code?: string | null;
}): SurfaceAuthorityStatus {
  const status = params.status ?? "";
  const code = params.code ?? "";
  if (
    status === "success" ||
    status === "invalid-request" ||
    status === "approval-required" ||
    status === "denied" ||
    status === "expired" ||
    status === "blocked" ||
    status === "recording-failed" ||
    status === "unavailable"
  ) {
    return status;
  }
  if (code === "INVALID_REQUEST") {
    return "invalid-request";
  }
  if (code === "APPROVAL_REQUIRED") {
    return "approval-required";
  }
  if (code === "APPROVAL_EXPIRED") {
    return "expired";
  }
  if (code === "SECURITY_DENY") {
    return "denied";
  }
  if (
    code === "ALLOWLIST_MISS" ||
    code === "EXECUTION_PLAN_MISS" ||
    code === "COMPANION_UNAVAILABLE" ||
    code === "PERMISSION_SCREEN_RECORDING"
  ) {
    return "blocked";
  }
  if (code === "RECORD_FAILED") {
    return "recording-failed";
  }
  if (code === "APPROVAL_ALREADY_CONSUMED" || code === "APPROVAL_REQUEST_MISMATCH") {
    return "blocked";
  }
  return "unavailable";
}

export function resolveSurfaceAuthorityStatusFromError(err: unknown): SurfaceAuthorityStatus {
  if (
    err &&
    typeof err === "object" &&
    "details" in err &&
    err.details &&
    typeof err.details === "object"
  ) {
    const details = err.details as { code?: unknown; status?: unknown };
    return normalizeSurfaceAuthorityStatus({
      status: typeof details.status === "string" ? details.status : undefined,
      code: typeof details.code === "string" ? details.code : undefined,
    });
  }
  if (err && typeof err === "object") {
    const topLevel = err as { code?: unknown; status?: unknown; message?: unknown };
    const normalized = normalizeSurfaceAuthorityStatus({
      status: typeof topLevel.status === "string" ? topLevel.status : undefined,
      code: typeof topLevel.code === "string" ? topLevel.code : undefined,
    });
    if (normalized !== "unavailable") {
      return normalized;
    }
    if (
      typeof topLevel.message === "string" &&
      /(unknown or expired approval id|approval expired or not found)/i.test(topLevel.message)
    ) {
      return "expired";
    }
    if (
      typeof topLevel.message === "string" &&
      /(approval request mismatch|request no longer matches the authoritative state)/i.test(
        topLevel.message,
      )
    ) {
      return "blocked";
    }
    return normalized;
  }
  if (
    typeof err === "string" &&
    /(unknown or expired approval id|approval expired or not found)/i.test(err)
  ) {
    return "expired";
  }
  if (
    typeof err === "string" &&
    /(approval request mismatch|request no longer matches the authoritative state)/i.test(err)
  ) {
    return "blocked";
  }
  return "unavailable";
}
