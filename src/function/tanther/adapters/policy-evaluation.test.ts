/**
 * Policy Evaluation Adapter Tests
 * 
 * Tests for the Function layer policy evaluation adapter.
 * These tests verify the integration between OpenClaw and Tanther Core.
 */

import { describe, it, expect } from "vitest";
import {
  evaluatePolicy,
  resolveExecApprovalDecision,
  formatSystemRunAllowlistMissMessage,
} from "./policy-evaluation.js";

describe("policy-evaluation adapter", () => {
  describe("resolveExecApprovalDecision", () => {
    it("should return 'allow-once' for 'allow-once'", () => {
      expect(resolveExecApprovalDecision("allow-once")).toBe("allow-once");
    });

    it("should return 'allow-always' for 'allow-always'", () => {
      expect(resolveExecApprovalDecision("allow-always")).toBe("allow-always");
    });

    it("should return null for 'deny'", () => {
      expect(resolveExecApprovalDecision("deny")).toBeNull();
    });

    it("should return null for undefined", () => {
      expect(resolveExecApprovalDecision(undefined)).toBeNull();
    });

    it("should return null for unknown values", () => {
      expect(resolveExecApprovalDecision("unknown")).toBeNull();
    });
  });

  describe("formatSystemRunAllowlistMissMessage", () => {
    it("should return default message without params", () => {
      expect(formatSystemRunAllowlistMissMessage()).toBe("SYSTEM_RUN_DENIED: allowlist miss");
    });

    it("should include shell wrapper info when shellWrapperBlocked", () => {
      const msg = formatSystemRunAllowlistMissMessage({ shellWrapperBlocked: true });
      expect(msg).toContain("shell wrappers");
      expect(msg).toContain("sh/bash/zsh");
    });

    it("should include Windows shell wrapper info when windowsShellWrapperBlocked", () => {
      const msg = formatSystemRunAllowlistMissMessage({ windowsShellWrapperBlocked: true });
      expect(msg).toContain("Windows shell wrappers");
      expect(msg).toContain("cmd.exe");
    });
  });

  describe("evaluatePolicy", () => {
    it("should deny when security is deny", async () => {
      const result = await evaluatePolicy({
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
      if (!result.allowed) {
        expect(result.eventReason).toBe("security=deny");
      }
    });

    it("should allow when security is full", async () => {
      const result = await evaluatePolicy({
        security: "full",
        ask: "off",
        analysisOk: true,
        allowlistSatisfied: true,
        approvalDecision: null,
        approved: false,
        isWindows: false,
        cmdInvocation: false,
        shellWrapperInvocation: false,
      });

      expect(result.allowed).toBe(true);
    });

    it("should require approval when allowlist miss and ask on-miss", async () => {
      const result = await evaluatePolicy({
        security: "allowlist",
        ask: "on-miss",
        analysisOk: true,
        allowlistSatisfied: false,
        approvalDecision: null,
        approved: false,
        isWindows: false,
        cmdInvocation: false,
        shellWrapperInvocation: false,
      });

      expect(result.allowed).toBe(false);
      expect(result.requiresAsk).toBe(true);
    });

    it("should allow when approved with allow-once", async () => {
      const result = await evaluatePolicy({
        security: "allowlist",
        ask: "on-miss",
        analysisOk: true,
        allowlistSatisfied: false,
        approvalDecision: "allow-once",
        approved: true,
        isWindows: false,
        cmdInvocation: false,
        shellWrapperInvocation: false,
      });

      expect(result.allowed).toBe(true);
      expect(result.approvalDecision).toBe("allow-once");
      expect(result.approvedByAsk).toBe(true);
    });
  });
});
