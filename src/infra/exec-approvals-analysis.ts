/**
 * Exec Approvals Analysis
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  isWindowsPlatform,
  splitCommandChainWithOperators,
  splitCommandChain,
  analyzeShellCommand,
  analyzeArgvCommand,
  buildSafeShellCommand,
  resolvePlannedSegmentArgv,
  buildSafeBinsShellCommand,
  buildEnforcedShellCommand,
  type ExecCommandSegment,
  type ExecCommandAnalysis,
  type ShellChainOperator,
  type ShellChainPart,
} from "../function/tanther/surfaces/exec-approvals-analysis.js";
