/**
 * Tanther Exec Policy - Compatibility Layer
 * 
 * This module now re-exports the native TypeScript implementation.
 * The Python adapter has been replaced with direct Tanther Core usage.
 * 
 * @deprecated Use exec-authority.ts for new code
 */

// Re-export from new implementation
export {
  evaluateExecPolicy as evaluateTantherSystemRunPolicy,
  type ExecPolicyDecision as TantherSystemRunPolicyDecision,
} from "./exec-authority.js";
