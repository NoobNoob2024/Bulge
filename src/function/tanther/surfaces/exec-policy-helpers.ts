/**
 * Exec Policy Helpers
 * 
 * Layer 2: Function
 * 
 * Policy helper functions migrated from infra/exec-approvals.ts
 */

import type { ExecSecurity, ExecAsk } from "../../../core/tanther/index.js";

/**
 * Returns the more restrictive security level.
 */
export function minSecurity(a: ExecSecurity, b: ExecSecurity): ExecSecurity {
  const order: Record<ExecSecurity, number> = { deny: 0, allowlist: 1, full: 2 };
  return order[a] <= order[b] ? a : b;
}

/**
 * Returns the more permissive ask level.
 */
export function maxAsk(a: ExecAsk, b: ExecAsk): ExecAsk {
  const order: Record<ExecAsk, number> = { off: 0, "on-miss": 1, always: 2 };
  return order[a] >= order[b] ? a : b;
}
