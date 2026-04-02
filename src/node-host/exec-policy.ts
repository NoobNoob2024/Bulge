/**
 * Node Host Exec Policy - Legacy Re-export Adapter
 * 
 * @status LEGACY-ADAPTER
 * @category Thin Re-export Layer
 * @deprecated This file is a thin re-export for backward compatibility.
 * 
 * WHAT THIS FILE DOES:
 * - Re-exports policy evaluation functions from Function layer
 * - Maintains backward compatibility for existing imports
 * 
 * WHAT THIS FILE DOES NOT DO:
 * - Does NOT contain business logic
 * - Does NOT make policy decisions
 * - Does NOT define schemas
 * 
 * MIGRATION STATUS:
 * - Core logic: ✅ Migrated to src/function/tanther/adapters/policy-evaluation.ts
 * - This file: ✅ Thin adapter only
 * 
 * MIGRATION GUIDE:
 * - Old: import { evaluateSystemRunPolicy } from "../node-host/exec-policy.js";
 * - New: import { evaluatePolicy } from "../function/tanther/index.js";
 * 
 * REMOVAL TIMELINE: v2.0.0
 * 
 * @see src/function/tanther/adapters/policy-evaluation.ts
 */

export {
  evaluatePolicy as evaluateSystemRunPolicy,
  resolveExecApprovalDecision,
  formatSystemRunAllowlistMissMessage,
  type SystemRunPolicyDecision,
} from "../function/tanther/adapters/policy-evaluation.js";
