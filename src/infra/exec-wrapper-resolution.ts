/**
 * Exec Wrapper Resolution
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  MAX_DISPATCH_WRAPPER_DEPTH,
  POSIX_SHELL_WRAPPERS,
  WINDOWS_CMD_WRAPPERS,
  POWERSHELL_WRAPPERS,
  DISPATCH_WRAPPER_EXECUTABLES,
  basenameLower,
  normalizeExecutableToken,
  isDispatchWrapperExecutable,
  isShellWrapperExecutable,
  unwrapKnownShellMultiplexerInvocation,
  isEnvAssignment,
  unwrapEnvInvocation,
  unwrapKnownDispatchWrapperInvocation,
  unwrapDispatchWrappersForResolution,
  resolveDispatchWrapperExecutionPlan,
  hasEnvManipulationBeforeShellWrapper,
  extractShellWrapperInlineCommand,
  extractShellWrapperCommand,
  type ShellWrapperCommand,
  type ShellMultiplexerUnwrapResult,
  type DispatchWrapperUnwrapResult,
  type DispatchWrapperExecutionPlan,
} from "../function/tanther/surfaces/exec-wrapper-resolution.js";
