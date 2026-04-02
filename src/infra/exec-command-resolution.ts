/**
 * Exec Command Resolution
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  DEFAULT_SAFE_BINS,
  resolveCommandResolution,
  resolveCommandResolutionFromArgv,
  type CommandResolution,
} from "../function/tanther/surfaces/exec-command-resolution.js";

// Type-only re-exports from exec-approvals-analysis (for compatibility)
export type {
  ExecArgvToken,
} from "../function/tanther/surfaces/exec-approvals-analysis.js";

// For functions that moved to exec-approvals-analysis, re-export them
export {
  matchAllowlist,
  parseExecArgvToken,
  resolveAllowlistCandidatePath,
} from "../function/tanther/surfaces/exec-approvals-analysis.js";
