/**
 * Exec Approvals
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther or core/tanther instead.
 */

// Re-export from Function layer (storage types)
export {
  DEFAULT_EXEC_APPROVAL_TIMEOUT_MS,
  type ExecAllowlistEntry,
  type SkillBinTrustEntry,
  type ExecApprovalsDefaults,
  type ExecApprovalsAgent,
  type ExecApprovalsFile,
  type ExecApprovalsSnapshot,
  type ExecApprovalsResolved,
  type ExecApprovalRequest,
  type ExecApprovalResolved,
  resolveExecApprovalsPath,
  resolveExecApprovalsSocketPath,
  normalizeExecApprovals,
  mergeExecApprovalsSocketDefaults,
  readExecApprovalsSnapshot,
  loadExecApprovals,
  saveExecApprovals,
  ensureExecApprovals,
  recordAllowlistUse,
  addAllowlistEntry,
} from "../function/tanther/surfaces/exec-approvals-storage.js";

// Re-export from Function layer (command resolution)
export {
  DEFAULT_SAFE_BINS,
  matchAllowlist,
  parseExecArgvToken,
  resolveAllowlistCandidatePath,
  resolveCommandResolution,
  resolveCommandResolutionFromArgv,
  type CommandResolution,
  type ExecArgvToken,
} from "../function/tanther/surfaces/exec-command-resolution.js";

// Re-export from Function layer (allowlist analysis)
export {
  normalizeSafeBins,
  resolveSafeBins,
  isSafeBinUsage,
  evaluateExecAllowlist,
  evaluateShellAllowlist,
  resolveAllowAlwaysPatterns,
} from "../function/tanther/surfaces/exec-approvals-allowlist.js";

export { analyzeShellCommand } from "../function/tanther/surfaces/exec-approvals-analysis.js";

// Re-export from Core layer (policy types)
export {
  type ExecHost,
  type ExecSecurity,
  type ExecAsk,
  normalizeExecHost,
  normalizeExecSecurity,
  normalizeExecAsk,
} from "../core/tanther/common-space.js";

// Re-export from Core layer (contracts)
export {
  type SystemRunApprovalBinding,
  type SystemRunApprovalFileOperand,
  type SystemRunApprovalPlan,
  type ExecApprovalRequestPayload,
  type ExecApprovalDecision,
} from "../core/tanther/tanther-openclaw-contracts.js";

// Re-export policy helpers
export {
  minSecurity,
  maxAsk,
} from "../function/tanther/surfaces/exec-policy-helpers.js";

// Legacy type alias for backward compatibility
export type { ExecApprovalDecision as ExecApprovalTransportDecision } from "../core/tanther/tanther-openclaw-contracts.js";

// Legacy socket request function (kept in infra due to jsonl-socket dependency)
export { requestExecApprovalViaSocket } from "./exec-approvals-socket.js";
