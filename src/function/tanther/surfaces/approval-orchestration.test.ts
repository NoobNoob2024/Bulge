/**
 * Approval Orchestration Surface Tests
 * 
 * Tests for the Function layer approval orchestration logic.
 * These tests verify the core business logic without OpenClaw infra dependencies.
 */

import { describe, it, expect, vi } from "vitest";
import { CommandState } from "../../../core/tanther/common-space.js";
import { GuardOutcome } from "../../../core/tanther/guard-contracts.js";
import {
  validateApprovalRequestContext,
  buildExecApprovalRequest,
  resolveTransportGrant,
  type ApprovalRequestContext,
} from "./approval-orchestration.js";

describe("approval-orchestration surface", () => {
  describe("validateApprovalRequestContext", () => {
    it("should return null for valid context", () => {
      const context: ApprovalRequestContext = {
        command: "echo hello",
        host: "node",
        security: "allowlist",
        ask: "on-miss",
        nodeId: "node-1",
      };

      expect(validateApprovalRequestContext(context)).toBeNull();
    });

    it("should error when host is missing", () => {
      const context: ApprovalRequestContext = {
        command: "echo hello",
        host: "",
        security: "allowlist",
        ask: "on-miss",
      };

      const errors = validateApprovalRequestContext(context);
      expect(errors).toHaveLength(1);
      expect(errors?.[0].field).toBe("host");
    });

    it("should error when command is missing", () => {
      const context: ApprovalRequestContext = {
        command: "",
        host: "node",
        security: "allowlist",
        ask: "on-miss",
        nodeId: "node-1",
      };

      const errors = validateApprovalRequestContext(context);
      expect(errors).toHaveLength(1);
      expect(errors?.[0].field).toBe("command");
    });

    it("should error when security is missing", () => {
      const context: ApprovalRequestContext = {
        command: "echo hello",
        host: "node",
        security: "",
        ask: "on-miss",
        nodeId: "node-1",
      };

      const errors = validateApprovalRequestContext(context);
      expect(errors).toHaveLength(1);
      expect(errors?.[0].field).toBe("security");
    });

    it("should error when ask is missing", () => {
      const context: ApprovalRequestContext = {
        command: "echo hello",
        host: "node",
        security: "allowlist",
        ask: "",
        nodeId: "node-1",
      };

      const errors = validateApprovalRequestContext(context);
      expect(errors).toHaveLength(1);
      expect(errors?.[0].field).toBe("ask");
    });

    it("should error when nodeId is missing for host=node", () => {
      const context: ApprovalRequestContext = {
        command: "echo hello",
        host: "node",
        security: "allowlist",
        ask: "on-miss",
        nodeId: undefined,
      };

      const errors = validateApprovalRequestContext(context);
      expect(errors).toHaveLength(1);
      expect(errors?.[0].field).toBe("nodeId");
    });

    it("should return multiple errors for multiple violations", () => {
      const context: ApprovalRequestContext = {
        command: "",
        host: "",
        security: "",
        ask: "",
      };

      const errors = validateApprovalRequestContext(context);
      expect(errors?.length).toBeGreaterThan(1);
    });
  });

  describe("buildExecApprovalRequest", () => {
    it("should build request with all fields", () => {
      const context: ApprovalRequestContext = {
        command: "echo hello",
        commandPreview: "echo hello world",
        commandArgv: ["echo", "hello"],
        cwd: "/home/user",
        agentId: "agent-1",
        sessionKey: "session-123",
        nodeId: "node-1",
        host: "node",
        security: "allowlist",
        ask: "on-miss",
        resolvedPath: "/usr/bin/echo",
      };

      const request = buildExecApprovalRequest({
        context,
        systemRunBinding: {
          envKeys: ["PATH", "HOME"],
          binding: {
            argv: ["echo", "hello"],
            cwd: "/home/user",
            agentId: "agent-1",
            sessionKey: "session-123",
            envHash: "env-hash",
          },
        },
      });

      expect(request.command).toBe("echo hello");
      expect(request.commandPreview).toBe("echo hello world");
      expect(request.commandArgv).toEqual(["echo", "hello"]);
      expect(request.cwd).toBe("/home/user");
      expect(request.agentId).toBe("agent-1");
      expect(request.sessionKey).toBe("session-123");
      expect(request.host).toBe("node");
      expect(request.security).toBe("allowlist");
      expect(request.ask).toBe("on-miss");
      expect(request.resolvedPath).toBe("/usr/bin/echo");
      expect(request.envKeys).toEqual(["PATH", "HOME"]);
    });

    it("should handle null values gracefully", () => {
      const context: ApprovalRequestContext = {
        command: "ls",
        host: "local",
        security: "full",
        ask: "off",
      };

      const request = buildExecApprovalRequest({
        context,
        systemRunBinding: null,
      });

      expect(request.command).toBe("ls");
      expect(request.cwd).toBeNull();
      expect(request.agentId).toBeNull();
      expect(request.envKeys).toBeUndefined();
    });
  });

  describe("resolveTransportGrant", () => {
    it("should grant for allow-always with valid authority", () => {
      const authority = {
        authority: "tanther" as const,
        commandId: "cmd-123",
        fingerprintId: "fp-456",
        snapshotHash: "hash-789",
        snapshotVersion: "v1",
        approvalScope: "exec:test",
        requiredApproverClass: "administrator",
        currentState: CommandState.APPROVED,
        guardDecision: GuardOutcome.PROCEED,
        stages: [],
        resolution: {
          decision: "allow-always" as const,
          currentState: CommandState.APPROVED,
          approverId: "user@example.com",
        },
      };

      const request = {
        command: "echo test",
        host: "local",
        security: "full",
        ask: "off",
      };

      const result = resolveTransportGrant({ authority, request });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.approved).toBe(true);
        expect(result.value.approvalDecision).toBe("allow-always");
        expect(result.value.approvalAuthority).toBe(authority);
        expect(result.value.approvalRequest).toBe(request);
      }
    });

    it("should require consumption for allow-once", () => {
      const authority = {
        authority: "tanther" as const,
        commandId: "cmd-123",
        fingerprintId: "fp-456",
        snapshotHash: "hash-789",
        snapshotVersion: "v1",
        approvalScope: "exec:test",
        requiredApproverClass: "administrator",
        currentState: CommandState.APPROVED,
        guardDecision: GuardOutcome.PROCEED,
        stages: [],
        resolution: {
          decision: "allow-once" as const,
          currentState: CommandState.APPROVED,
          approverId: "user@example.com",
        },
      };

      const request = {
        command: "echo test",
        host: "local",
        security: "full",
        ask: "off",
      };

      const result = resolveTransportGrant({ authority, request });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("APPROVAL_REQUIRED");
      }
    });

    it("should fail when authority is missing", () => {
      const request = {
        command: "echo test",
        host: "local",
        security: "full",
        ask: "off",
      };

      const result = resolveTransportGrant({ authority: null, request });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("APPROVAL_AUTHORITY_MISSING");
      }
    });
  });
});
