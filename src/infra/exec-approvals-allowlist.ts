/**
 * Exec Approvals Allowlist
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  normalizeSafeBins,
  resolveSafeBins,
  isSafeBinUsage,
  evaluateExecAllowlist,
  evaluateShellAllowlist,
  resolveAllowAlwaysPatterns,
  type ExecAllowlistContext,
  type ExecAllowlistEvaluation,
  type ExecAllowlistAnalysis,
  type ExecSegmentSatisfiedBy,
  type SkillBinTrustEntry,
} from "../function/tanther/surfaces/exec-approvals-allowlist.js";
