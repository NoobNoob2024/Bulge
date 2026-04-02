/**
 * Tanther Exec Authority - Compatibility Layer
 * 
 * This module now re-exports the native TypeScript implementation.
 * The Python adapter has been replaced with direct Tanther Core usage.
 * 
 * @deprecated Use exec-authority.ts for new code
 */

// Re-export types from new implementation
export type {
  ExecAuthorityStage as TantherExecApprovalStage,
  ExecAuthorityRecord as TantherExecApprovalAuthorityRecord,
  ExecAuthorityMatchResult as TantherExecApprovalMatchResult,
  ExecPostExecutionRecord as TantherExecPostExecutionRecord,
  ExecApprovalRequest as ExecApprovalRequestPayload,
} from "./exec-authority.js";

// Re-export functions from new implementation with compatible signatures
export {
  initExecApprovalAuthority as createTantherExecApprovalAuthority,
  prepareExecRunAuthority as createTantherSystemRunAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  recordExecPostExecution,
  consumeExecApprovalAuthority,
  getExecAuthorityService,
  resetExecAuthorityService,
} from "./exec-authority.js";

// Legacy type aliases for backward compatibility
import type { ExecAuthorityMatchResult } from "./exec-authority.js";

/** @deprecated Use ExecAuthorityMatchResult instead */
export type TantherExecApprovalConsumeResult = ExecAuthorityMatchResult;
