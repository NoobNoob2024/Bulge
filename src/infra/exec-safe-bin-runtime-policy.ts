/**
 * Safe Bin Runtime Policy
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  isInterpreterLikeSafeBin,
  listInterpreterLikeSafeBins,
  resolveExecSafeBinRuntimePolicy,
  resolveMergedSafeBinProfileFixtures,
  type ExecSafeBinConfigScope,
} from "../function/tanther/surfaces/safe-bin-runtime-policy.js";
