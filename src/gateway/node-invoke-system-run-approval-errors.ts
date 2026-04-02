/**
 * Node Invoke System Run Approval Errors - Legacy Error Helpers
 * 
 * @status LEGACY-ADAPTER
 * @category OpenClaw Integration Layer
 * @deprecated Error helpers for legacy node-invoke-system-run-approval.ts
 * 
 * MIGRATION STATUS:
 * - These error types are specific to OpenClaw's legacy approval flow
 * - New code should use error types from src/core/tanther/errors.ts
 * 
 * REPLACEMENT PLAN:
 * - v2.0.0: Use core/tanther error system directly
 * 
 * @see src/core/tanther/errors.ts
 * @see src/gateway/node-invoke-system-run-approval.ts
 */

import { normalizeSurfaceAuthorityStatus } from "./surface-authority-outcome.js";

export type SystemRunApprovalGuardError = {
  ok: false;
  message: string;
  details: Record<string, unknown>;
};

export function systemRunApprovalGuardError(params: {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}): SystemRunApprovalGuardError {
  const details = params.details ? { ...params.details } : {};
  return {
    ok: false,
    message: params.message,
    details: {
      code: params.code,
      status: normalizeSurfaceAuthorityStatus({
        code: params.code,
      }),
      ...details,
    },
  };
}

export function systemRunApprovalRequired(runId: string): SystemRunApprovalGuardError {
  return systemRunApprovalGuardError({
    code: "APPROVAL_REQUIRED",
    message: "approval required",
    details: { runId },
  });
}
