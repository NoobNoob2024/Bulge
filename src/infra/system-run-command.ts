/**
 * System Run Command
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  formatExecCommand,
  extractShellCommandFromArgv,
  validateSystemRunCommandConsistency,
  resolveSystemRunCommand,
  resolveSystemRunCommandRequest,
  type SystemRunCommandValidation,
  type ResolvedSystemRunCommand,
} from "../function/tanther/surfaces/system-run-command.js";
