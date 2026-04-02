/**
 * Node Host Exec Policy Tests (Legacy Compatibility)
 * 
 * @deprecated These tests have been moved to src/function/tanther/adapters/
 * This file verifies backward compatibility only.
 * 
 * New tests: src/function/tanther/adapters/policy-evaluation.test.ts
 * Migration guide: Import from function/tanther instead of node-host/exec-policy
 * Removal: v2.0.0
 */

import { describe, it, expect } from "vitest";
import {
  evaluateSystemRunPolicy,
  resolveExecApprovalDecision,
} from "./exec-policy.js";

/**
 * Minimal compatibility smoke tests.
 * Full test coverage is in src/function/tanther/adapters/policy-evaluation.test.ts
 */
describe("exec-policy (legacy compatibility)", () => {
  it("should still export evaluateSystemRunPolicy", async () => {
    const result = await evaluateSystemRunPolicy({
      security: "deny",
      ask: "off",
      analysisOk: true,
      allowlistSatisfied: false,
      approvalDecision: null,
      approved: false,
      isWindows: false,
      cmdInvocation: false,
      shellWrapperInvocation: false,
    });

    expect(result.allowed).toBe(false);
  });

  it("should still export resolveExecApprovalDecision", () => {
    expect(resolveExecApprovalDecision("allow-once")).toBe("allow-once");
  });
});
