/**
 * Gateway Tanther Exec Authority
 * 
 * Direct export from Tanther Core TypeScript implementation.
 * Replaces the Python adapter with native TypeScript.
 */

export {
  // Core service
  ExecAuthorityService,
  getExecAuthorityService,
  resetExecAuthorityService,
  
  // Convenience functions
  initExecApprovalAuthority,
  prepareExecRunAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  recordExecPostExecution,
  consumeExecApprovalAuthority,
  evaluateExecPolicy,
  
  // Types
  type ExecAuthorityStage,
  type ExecAuthorityRecord,
  type ExecAuthorityMatchResult,
  type ExecPostExecutionRecord,
  type ExecPolicyDecision,
  type ExecApprovalRequest,
} from "../core/tanther/exec-authority.js";

// Legacy type aliases for backward compatibility
export type {
  ExecAuthorityStage as TantherExecApprovalStage,
  ExecAuthorityRecord as TantherExecApprovalAuthorityRecord,
  ExecAuthorityMatchResult as TantherExecApprovalMatchResult,
  ExecPostExecutionRecord as TantherExecPostExecutionRecord,
  ExecApprovalRequest as ExecApprovalRequestPayload,
} from "../core/tanther/exec-authority.js";

// Legacy function aliases
export {
  initExecApprovalAuthority as createTantherExecApprovalAuthority,
  prepareExecRunAuthority as createTantherSystemRunAuthority,
} from "../core/tanther/exec-authority.js";

/** @deprecated Use ExecAuthorityMatchResult instead */
export type TantherExecApprovalConsumeResult = import("../core/tanther/exec-authority.js").ExecAuthorityMatchResult;
