/**
 * Tanther TypeScript Implementation - Integration Tests
 * 
 * Verifies the complete Tanther Core + Function integration without Python dependencies.
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  // Service
  initTantherService,
  resetTantherService,
  // Exec Authority
  initExecApprovalAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  consumeExecApprovalAuthority,
  evaluateExecPolicy,
  // State
  CommandState,
} from "./index.js";

describe("Tanther Integration", () => {
  beforeEach(() => {
    resetTantherService();
  });

  describe("Service Lifecycle", () => {
    it("should initialize Tanther service", () => {
      const service = initTantherService({ debug: false });
      expect(service).toBeDefined();
      expect(service.stateController).toBeDefined();
      expect(service.guardEngine).toBeDefined();
    });

    it("should auto-initialize on first use", () => {
      const service = initTantherService();
      expect(service).toBeDefined();
    });

    it("should reset service correctly", () => {
      initTantherService();
      resetTantherService();
      // After reset, a new service should be created on init
      const newService = initTantherService();
      expect(newService).toBeDefined();
    });
  });

  describe("Exec Authority Flow", () => {
    it("should initialize approval authority", async () => {
      const authority = await initExecApprovalAuthority({
        approvalId: "test-approval-1",
        request: {
          command: "echo hello",
          commandPreview: "echo hello",
          commandArgv: ["echo", "hello"],
          agentId: "test-agent",
          cwd: "/tmp",
        },
      });

      expect(authority).toBeDefined();
      expect(authority.authority).toBe("tanther");
      expect(authority.commandId).toBeDefined();
      expect(authority.fingerprintId).toBeDefined();
      expect(authority.snapshotHash).toBeDefined();
      expect(authority.stages).toBeInstanceOf(Array);
    });

    it("should resolve approval with allow-once", async () => {
      const approvalId = "test-approval-2";
      
      // Initialize
      const authority = await initExecApprovalAuthority({
        approvalId,
        request: {
          command: "echo hello",
          commandPreview: "echo hello",
          agentId: "test-agent",
        },
      });

      // Resolve
      const resolved = await resolveExecApprovalAuthority({
        authority,
        approvalId,
        decision: "allow-once",
        resolvedBy: "test-user",
      });

      expect(resolved).toBeDefined();
      expect(resolved.resolution).toBeDefined();
      expect(resolved.resolution?.decision).toBe("allow-once");
      expect(resolved.resolution?.approverId).toBe("test-user");
    });

    it("should resolve approval with deny", async () => {
      const approvalId = "test-approval-3";
      
      // Initialize
      const authority = await initExecApprovalAuthority({
        approvalId,
        request: {
          command: "rm -rf /",
          commandPreview: "rm -rf /",
          agentId: "test-agent",
        },
      });

      // Resolve with deny
      const resolved = await resolveExecApprovalAuthority({
        authority,
        approvalId,
        decision: "deny",
        resolvedBy: "test-user",
      });

      expect(resolved).toBeDefined();
      expect(resolved.currentState).toBe(CommandState.REVERSED);
    });

    it("should match approval authority with runtime context", async () => {
      const approvalId = "test-approval-4";
      
      await initExecApprovalAuthority({
        approvalId,
        request: {
          command: "ls -la",
          commandArgv: ["ls", "-la"],
          agentId: "test-agent",
          cwd: "/home",
        },
      });

      const match = await matchExecApprovalAuthority({
        approvalId,
        request: {
          command: "ls -la",
          commandArgv: ["ls", "-la"],
          agentId: "test-agent",
          cwd: "/home",
        },
        requestedByConnId: "conn-123",
        requestedByDeviceId: "device-456",
        runtime: {
          nodeId: "node-1",
          connId: "conn-123",
          deviceId: "device-456",
          argv: ["ls", "-la"],
          cwd: "/home",
          agentId: "test-agent",
          sessionKey: "session-789",
          env: { PATH: "/usr/bin" },
        },
      });

      expect(match.ok).toBe(true);
    });

    it("should consume approval authority", async () => {
      const approvalId = "test-approval-5";
      
      const authority = await initExecApprovalAuthority({
        approvalId,
        request: {
          command: "echo test",
          agentId: "test-agent",
        },
      });

      // First resolve it
      const resolved = await resolveExecApprovalAuthority({
        authority,
        approvalId,
        decision: "allow-once",
        resolvedBy: "test-user",
      });

      // Then consume it
      const consume = await consumeExecApprovalAuthority({
        approvalId,
        authority: resolved,
        request: {
          command: "echo test",
          agentId: "test-agent",
        },
        runId: "run-123",
      });

      expect(consume.ok).toBe(true);
      if (consume.ok) {
        expect(consume.authority).toBeDefined();
        expect(consume.authority.currentState).toBe(CommandState.COMMITTED);
      }
    });
  });

  describe("Policy Evaluation", () => {
    it("should deny execution when security is deny", async () => {
      const decision = await evaluateExecPolicy({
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

      expect(decision.allowed).toBe(false);
      expect(decision.eventReason).toBe("security=deny");
    });

    it("should allow execution when security is full", async () => {
      const decision = await evaluateExecPolicy({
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

      expect(decision.allowed).toBe(true);
    });

    it("should block shell wrapper when security is not full", async () => {
      const decision = await evaluateExecPolicy({
        security: "allowlist",
        ask: "off",
        analysisOk: true,
        allowlistSatisfied: true,
        approvalDecision: null,
        approved: false,
        isWindows: false,
        cmdInvocation: false,
        shellWrapperInvocation: true,
      });

      expect(decision.allowed).toBe(false);
      expect(decision.shellWrapperBlocked).toBe(true);
    });

    it("should allow approved execution", async () => {
      const decision = await evaluateExecPolicy({
        security: "allowlist",
        ask: "off",
        analysisOk: true,
        allowlistSatisfied: false,
        approvalDecision: "allow-once",
        approved: true,
        isWindows: false,
        cmdInvocation: false,
        shellWrapperInvocation: false,
      });

      expect(decision.allowed).toBe(true);
      expect(decision.approvalDecision).toBe("allow-once");
      expect(decision.approvedByAsk).toBe(true);
    });
  });

  describe("Complete Execution Flow", () => {
    it("should handle a complete execution lifecycle", async () => {
      const approvalId = "test-complete-flow";
      const request = {
        command: "git status",
        commandArgv: ["git", "status"],
        commandPreview: "git status",
        agentId: "test-agent",
        cwd: "/workspace",
      };

      // Step 1: Initialize approval authority
      const authority = await initExecApprovalAuthority({
        approvalId,
        request,
      });
      expect(authority.currentState).toBe(CommandState.PROPOSED);

      // Step 2: Resolve with approval
      const resolved = await resolveExecApprovalAuthority({
        authority,
        approvalId,
        decision: "allow-once",
        resolvedBy: "developer@example.com",
      });
      expect(resolved.resolution?.decision).toBe("allow-once");

      // Step 3: Match with runtime context
      const match = await matchExecApprovalAuthority({
        approvalId,
        request,
        runtime: {
          nodeId: "node-1",
          argv: request.commandArgv,
          cwd: request.cwd,
          agentId: request.agentId,
        },
      });
      expect(match.ok).toBe(true);

      // Step 4: Consume the approval
      const consume = await consumeExecApprovalAuthority({
        approvalId,
        authority: resolved,
        request,
        runId: "run-complete-flow",
      });
      expect(consume.ok).toBe(true);
    });
  });
});
