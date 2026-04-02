/**
 * Tanther Exec Authority - Native TypeScript Implementation
 * 
 * Replaces the Python adapter (tanther-exec-authority.ts) with direct
 * TypeScript Tanther Core usage.
 * 
 * This module provides:
 * - Command execution authority management
 * - Approval lifecycle management
 * - Policy evaluation using GuardEngine
 * - State tracking using StateController
 */

import { createHash } from "node:crypto";
import {
  CommandState,
  IntentType,
  ApprovalMode,
  ApprovalDecision,
  ApprovalReasonClass,
  ApproverType,
  RequiredApproverClass,
  SourceKind,
  StepKind,
  SideEffectClass,
  SensitivityLevel,
  RiskLevel,
  TargetType,
  CapabilityClass,
  InteractionMode,
  TrustClass,
  ReversibilityHint,
  type Command,
  type CommandIntent,
  type CommandTarget,
  type CommandContext,
  type CommandStep,
  type CapabilityReference,
  type RiskProfile,
  type ApprovalRequirement,
  type RollbackPlan,
  type EvidenceRequirement,
  type ApprovalRecord,
  buildCommand,
  deriveCommandId,
  createCommandContext,
  createCommandIntent,
  createCommandTarget,
  createCommandStep,
  createCapabilityReference,
  createRiskProfile,
  createApprovalRequirement,
  createRollbackPlan,
  createEvidenceRequirement,
  createSourceProvenance,
} from "./common-space.js";
import { GuardOutcome, type GuardDecision } from "./guard-contracts.js";
import { GuardEngine } from "./guard-engine.js";
import {
  StateController,
  createStateController,
  type CommandStateRecord,
  type ApprovalBinding,
} from "./state-controller.js";
import {
  createExecutionReceipt,
  createEvidenceRecord,
  ExecutionStatus,
} from "./receipt-evidence-rollback.js";
import { EvidenceKind, EvidenceCaptureStage } from "./common-space.js";
import { TantherValidationError } from "./errors.js";
import type {
  ExecApprovalRequestPayload,
  TantherApprovalResolution,
} from "./tanther-openclaw-contracts.js";

// ============================================================================
// Types
// ============================================================================

// Note: ExecApprovalDecision is defined in infra/exec-approvals.ts
// Use ExtendedExecApprovalDecision from node-host/exec-policy.ts for null-inclusive variant

export type ExecAuthorityStage = {
  stageName: string;
  outcome: "proceed" | "block";
  blocking: boolean;
  rationale: string;
};

export type ExecAuthorityRecord = {
  authority: "tanther";
  commandId: string;
  fingerprintId: string;
  snapshotHash: string;
  snapshotVersion: string;
  approvalScope: string;
  requiredApproverClass: string;
  currentState: CommandState;
  guardDecision: GuardOutcome;
  stages: ExecAuthorityStage[];
  resolution?: TantherApprovalResolution & { currentState: CommandState };
};

export type ExecAuthorityMatchResult =
  | { ok: true }
  | { ok: false; code: string; message: string; details?: Record<string, unknown> };

export type ExecPostExecutionRecord = {
  currentState: CommandState;
  receiptId?: string;
  evidenceIds: string[];
  rollbackStatus?: string;
};

export type ExecPolicyDecision = {
  allowed: boolean;
  eventReason?: "security=deny" | "approval-required" | "allowlist-miss";
  analysisOk: boolean;
  allowlistSatisfied: boolean;
  shellWrapperBlocked: boolean;
  windowsShellWrapperBlocked: boolean;
  requiresAsk: boolean;
  approvalDecision: "allow-once" | "allow-always" | null;
  approvedByAsk: boolean;
};

export interface ExecApprovalRequest extends ExecApprovalRequestPayload {}

// ============================================================================
// Exec Authority Service
// ============================================================================

export class ExecAuthorityService {
  private stateController: StateController;
  private guardEngine: GuardEngine;
  private commands: Map<string, Command> = new Map();
  private approvalCommands: Map<string, string> = new Map();
  private commandApprovals: Map<string, ApprovalRecord> = new Map();

  constructor() {
    this.stateController = createStateController();
    this.guardEngine = new GuardEngine();
  }

  /**
   * Initialize a new command execution authority.
   */
  async initApprovalAuthority(params: {
    approvalId: string;
    request: ExecApprovalRequest;
  }): Promise<ExecAuthorityRecord> {
    const { approvalId, request } = params;

    // Build command from exec request
    const command = this.buildCommandFromExecRequest(approvalId, request);
    this.commands.set(command.commandId, command);
    this.approvalCommands.set(approvalId, command.commandId);

    // Register with state controller
    this.stateController.registerCommand({
      command,
      transitionActor: request.agentId ?? "system",
      idempotencyKey: approvalId,
    });

    // Evaluate pre-execution guard
    const { executionFingerprint, guardDecision } = this.guardEngine.evaluatePreExecution({
      command,
      allowMissingApprovalRecord: true,
    });

    // Process guard decision
    this.stateController.processGuardDecision({
      commandId: command.commandId,
      guardDecision,
      transitionActor: request.agentId ?? "system",
    });

    // Build authority record
    const record: ExecAuthorityRecord = {
      authority: "tanther",
      commandId: command.commandId,
      fingerprintId: executionFingerprint.fingerprintId,
      snapshotHash: executionFingerprint.canonicalSnapshotHash,
      snapshotVersion: executionFingerprint.snapshotVersion,
      approvalScope: command.approvalRequirement.approvalScope,
      requiredApproverClass: command.approvalRequirement.requiredApproverClass,
      currentState: command.currentState,
      guardDecision: guardDecision.finalOutcome,
      stages: guardDecision.stageResults.map((s) => ({
        stageName: s.stageName,
        outcome: s.stageOutcome as "proceed" | "block",
        blocking: s.blocking,
        rationale: s.rationale,
      })),
    };

    return record;
  }

  /**
   * Prepare a system run authority (for node execution).
   */
  async prepareRunAuthority(params: {
    runId: string;
    request: ExecApprovalRequest;
  }): Promise<ExecAuthorityRecord> {
    // System runs have similar initialization but may have different defaults
    return this.initApprovalAuthority({
      approvalId: params.runId,
      request: {
        ...params.request,
        security: params.request.security ?? "allowlist",
        ask: params.request.ask ?? "on-miss",
      },
    });
  }

  /**
   * Resolve an approval decision.
   */
  async resolveApprovalAuthority(params: {
    authority: ExecAuthorityRecord;
    approvalId: string;
    decision: "allow-once" | "allow-always" | "deny";
    resolvedBy?: string | null;
  }): Promise<ExecAuthorityRecord> {
    const { authority, approvalId, decision, resolvedBy } = params;

    const command = this.commands.get(authority.commandId);
    if (!command) {
      throw new TantherValidationError("ExecAuthority", [
        { fieldName: "commandId", message: `command not found: ${authority.commandId}` },
      ]);
    }

    if (decision === "deny") {
      // Transition to reversed state
      this.stateController.transitionState({
        commandId: command.commandId,
        toState: CommandState.REVERSED,
        transitionReason: "approval denied",
        transitionActor: resolvedBy ?? "system",
      });

      return {
        ...authority,
        currentState: CommandState.REVERSED,
      };
    }

    // Create approval record
    const approvalRecord: ApprovalRecord = {
      approvalId,
      commandId: command.commandId,
      approverType: ApproverType.HUMAN,
      approverClass: RequiredApproverClass.ADMINISTRATOR,
      approverId: resolvedBy ?? "unknown",
      approvalScope: command.approvalRequirement.approvalScope,
      approvalDecision: ApprovalDecision.APPROVED,
      approvalReason: `exec approval resolved with decision: ${decision}`,
      approvedAt: new Date(),
    };

    this.commandApprovals.set(command.commandId, approvalRecord);

    // Bind approval to command
    this.stateController.bindApproval({ approvalRecord });

    // Re-evaluate guard with approval
    const { guardDecision } = this.guardEngine.evaluatePreExecution({
      command,
      approvalRecord,
    });

    // Process guard decision
    const stateRecord = this.stateController.processGuardDecision({
      commandId: command.commandId,
      guardDecision,
      transitionActor: resolvedBy ?? "system",
    });

    return {
      ...authority,
      currentState: stateRecord.currentState,
      guardDecision: guardDecision.finalOutcome,
      stages: guardDecision.stageResults.map((s) => ({
        stageName: s.stageName,
        outcome: s.stageOutcome as "proceed" | "block",
        blocking: s.blocking,
        rationale: s.rationale,
      })),
      resolution: {
        decision,
        currentState: stateRecord.currentState,
        approvalId,
        approverId: resolvedBy ?? null,
      },
    };
  }

  /**
   * Match approval authority with runtime context.
   */
  async matchApprovalAuthority(params: {
    approvalId: string;
    authority?: ExecAuthorityRecord;
    request: ExecApprovalRequest;
    requestedByConnId?: string | null;
    requestedByDeviceId?: string | null;
    runtime: {
      nodeId?: string | null;
      connId?: string | null;
      deviceId?: string | null;
      argv: string[];
      cwd?: string | null;
      agentId?: string | null;
      sessionKey?: string | null;
      env?: Record<string, string> | null;
    };
  }): Promise<ExecAuthorityMatchResult> {
    const { approvalId, authority, request, runtime } = params;

    // Get command from authority if provided, otherwise search by approvalId
    let command: Command | undefined;
    if (authority) {
      command = this.commands.get(authority.commandId);
    } else {
      const commandId = this.approvalCommands.get(approvalId);
      if (commandId) {
        command = this.commands.get(commandId);
      }
    }

    if (!command) {
      for (const approvalRecord of this.commandApprovals.values()) {
        if (approvalRecord.approvalId === approvalId) {
          command = this.commands.get(approvalRecord.commandId);
          break;
        }
      }
    }

    // Fail-closed: Command must exist
    if (!command) {
      return {
        ok: false,
        code: "COMMAND_NOT_FOUND",
        message: `No command found for approval: ${approvalId}`,
      };
    }

    // Pending approvals are matched while still in CHECKED state, before human resolution.
    const stateRecord = this.stateController.getStateRecord(command.commandId);
    if (!stateRecord) {
      return {
        ok: false,
        code: "STATE_NOT_FOUND",
        message: `No state record found for command: ${command.commandId}`,
      };
    }

    if (
      stateRecord.currentState !== CommandState.CHECKED &&
      stateRecord.currentState !== CommandState.APPROVED &&
      stateRecord.currentState !== CommandState.COMMITTED
    ) {
      return {
        ok: false,
        code: "INVALID_STATE",
        message: `Command is in state ${stateRecord.currentState}, expected CHECKED, APPROVED, or COMMITTED`,
      };
    }

    // Fail-closed: Agent ID must match if specified
    if (request.agentId && runtime.agentId && request.agentId !== runtime.agentId) {
      return {
        ok: false,
        code: "AGENT_MISMATCH",
        message: "Agent ID mismatch between request and runtime",
      };
    }

    // Fail-closed: Working directory must match if specified
    if (request.cwd && runtime.cwd && request.cwd !== runtime.cwd) {
      return {
        ok: false,
        code: "CWD_MISMATCH",
        message: "Working directory mismatch between request and runtime",
      };
    }

    // All checks passed
    return { ok: true };
  }

  /**
   * Record post-execution results.
   */
  async recordPostExecution(params: {
    approvalId: string;
    authority: ExecAuthorityRecord;
    request: ExecApprovalRequest;
    runId: string;
    result: {
      success: boolean;
      timedOut: boolean;
      exitCode?: number | null;
      stdout?: string;
      stderr?: string;
      error?: string | null;
    };
  }): Promise<ExecPostExecutionRecord> {
    const { authority, result } = params;
    const command = this.commands.get(authority.commandId);

    if (!command) {
      throw new TantherValidationError("ExecAuthority", [
        { fieldName: "commandId", message: `command not found: ${authority.commandId}` },
      ]);
    }

    // Transition to executed state
    this.stateController.transitionState({
      commandId: command.commandId,
      toState: CommandState.EXECUTED,
      transitionReason: result.success ? "execution succeeded" : "execution completed",
      transitionActor: params.request.agentId ?? "system",
    });

    // Capture evidence
    const evidenceIds: string[] = [];
    if (command.evidenceRequirements.length > 0) {
      const evidenceRecords = command.evidenceRequirements.map((req, index) =>
        createEvidenceRecord(
          `${authority.commandId}-evidence-${index}`,
          authority.commandId,
          req.evidenceKind,
          req.captureStage,
          result.stdout ?? "",
          new Date(),
          null,
          null,
          undefined
        )
      );

      this.stateController.bindEvidence({
        commandId: command.commandId,
        evidenceRecords,
      });

      evidenceIds.push(...evidenceRecords.map((e) => e.evidenceId));
    }

    // Create execution receipt
    const receipt = createExecutionReceipt(
      `${authority.commandId}-receipt`,
      authority.commandId,
      "exec-connector",
      result.success ? ExecutionStatus.SUCCEEDED : ExecutionStatus.FAILED,
      new Date(Date.now() - (result.timedOut ? 60000 : 0)),
      new Date(),
      result.success ? "execution completed successfully" : `execution failed: ${result.error ?? "unknown error"}`,
      evidenceIds,
      true
    );

    this.stateController.bindReceipt({ executionReceipt: receipt });

    // Transition to recorded state
    const finalState = this.stateController.transitionState({
      commandId: command.commandId,
      toState: CommandState.RECORDED,
      transitionReason: "execution recorded",
      transitionActor: params.request.agentId ?? "system",
    });

    return {
      currentState: finalState.currentState,
      receiptId: receipt.receiptId,
      evidenceIds,
    };
  }

  /**
   * Consume approval authority for execution.
   */
  async consumeApprovalAuthority(params: {
    approvalId: string;
    authority: ExecAuthorityRecord;
    request: ExecApprovalRequest;
    runId: string;
  }): Promise<{ ok: true; authority: ExecAuthorityRecord } | { ok: false; code: string; message: string; details?: Record<string, unknown> }> {
    const { authority } = params;
    const command = this.commands.get(authority.commandId);

    if (!command) {
      return { ok: false, code: "COMMAND_NOT_FOUND", message: `command not found: ${authority.commandId}` };
    }

    const stateRecord = this.stateController.getStateRecord(authority.commandId);
    if (!stateRecord) {
      return { ok: false, code: "STATE_NOT_FOUND", message: `state not found: ${authority.commandId}` };
    }

    // Can only consume if approved or committed
    if (stateRecord.currentState !== CommandState.APPROVED && stateRecord.currentState !== CommandState.COMMITTED) {
      return {
        ok: false,
        code: "INVALID_STATE",
        message: `cannot consume command in state: ${stateRecord.currentState}`,
      };
    }

    // Transition to committed state
    this.stateController.transitionState({
      commandId: command.commandId,
      toState: CommandState.COMMITTED,
      transitionReason: "approval consumed",
      transitionActor: params.request.agentId ?? "system",
    });

    // Return updated authority
    const updatedAuthority: ExecAuthorityRecord = {
      ...authority,
      currentState: CommandState.COMMITTED,
    };

    return { ok: true, authority: updatedAuthority };
  }

  /**
   * Evaluate system run policy.
   */
  async evaluatePolicy(params: {
    security: "deny" | "allowlist" | "full";
    ask: "off" | "on-miss" | "always";
    analysisOk: boolean;
    allowlistSatisfied: boolean;
    approvalDecision: "allow-once" | "allow-always" | null;
    approved?: boolean;
    isWindows: boolean;
    cmdInvocation: boolean;
    shellWrapperInvocation: boolean;
  }): Promise<ExecPolicyDecision> {
    const {
      security,
      ask,
      analysisOk,
      allowlistSatisfied,
      approvalDecision,
      approved = false,
      isWindows,
      cmdInvocation,
      shellWrapperInvocation,
    } = params;

    // Security check
    if (security === "deny") {
      return {
        allowed: false,
        eventReason: "security=deny",
        analysisOk,
        allowlistSatisfied,
        shellWrapperBlocked: false,
        windowsShellWrapperBlocked: false,
        requiresAsk: false,
        approvalDecision: null,
        approvedByAsk: false,
      };
    }

    // Shell wrapper blocking
    const shellWrapperBlocked = shellWrapperInvocation && security !== "full";
    const windowsShellWrapperBlocked = isWindows && cmdInvocation && security !== "full";

    if (shellWrapperBlocked || windowsShellWrapperBlocked) {
      return {
        allowed: false,
        eventReason: "security=deny",
        analysisOk,
        allowlistSatisfied,
        shellWrapperBlocked,
        windowsShellWrapperBlocked,
        requiresAsk: false,
        approvalDecision: null,
        approvedByAsk: false,
      };
    }

    // Allowlist check
    if (security === "allowlist" && !allowlistSatisfied) {
      // Check if ask is enabled
      const requiresAsk = ask === "always" || (ask === "on-miss" && !approved);

      if (requiresAsk && !approved) {
        return {
          allowed: false,
          eventReason: "approval-required",
          analysisOk,
          allowlistSatisfied,
          shellWrapperBlocked,
          windowsShellWrapperBlocked,
          requiresAsk: true,
          approvalDecision: null,
          approvedByAsk: false,
        };
      }
    }

    // Check approval
    if (approved && approvalDecision) {
      return {
        allowed: true,
        analysisOk,
        allowlistSatisfied,
        shellWrapperBlocked,
        windowsShellWrapperBlocked,
        requiresAsk: false,
        approvalDecision,
        approvedByAsk: true,
      };
    }

    // Default allow
    return {
      allowed: security === "full" || allowlistSatisfied,
      eventReason: security === "full" || allowlistSatisfied ? undefined : "allowlist-miss",
      analysisOk,
      allowlistSatisfied,
      shellWrapperBlocked,
      windowsShellWrapperBlocked,
      requiresAsk: false,
      approvalDecision: approved ? approvalDecision : null,
      approvedByAsk: false,
    };
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private buildCommandFromExecRequest(approvalId: string, request: ExecApprovalRequest): Command {
    const workspaceId = request.agentId ?? "default";
    const actorId = request.agentId ?? "system";

    // Determine intent based on command
    const intent: CommandIntent = {
      intentType: IntentType.OPERATE,
      intentSummary: `execute: ${request.command}`,
      expectedOutcome: "command execution completed",
      sensitivityLevel: SensitivityLevel.MODERATE,
    };

    const target: CommandTarget = {
      targetType: TargetType.SERVICE,
      targetRef: request.resolvedPath ?? request.command,
      scopeRef: request.cwd ?? "/",
    };

    const context: CommandContext = {
      requestId: approvalId,
      sessionId: request.sessionKey ?? null,
      traceId: null,
      originPort: request.host ?? "node",
      originProtocol: "exec",
    };

    const step: CommandStep = {
      stepId: "exec-1",
      stepKind: StepKind.EXECUTE,
      stepDescription: request.commandPreview ?? request.command,
      dependsOn: [],
      requestedEffect: `execute ${request.command}`,
      requiredCapabilities: ["exec-shell"],
      expectedEvidence: ["exec-log-1", "exec-receipt-1"],
    };

    const capability: CapabilityReference = createCapabilityReference(
      "exec-shell",
      CapabilityClass.EXECUTE,
      TargetType.SERVICE,
      InteractionMode.SYNCHRONOUS,
      TrustClass.SCOPED,
      "exec",
      ReversibilityHint.IRREVERSIBLE,
      {
        minimumRiskLevel: RiskLevel.MODERATE,
        minimumApprovalMode: request.ask === "always" ? ApprovalMode.HUMAN : ApprovalMode.NONE,
      }
    );

    const riskProfile: RiskProfile = {
      riskLevel: RiskLevel.MODERATE,
      riskFactors: ["shell_execution"],
      requiresHumanApproval: true,
      sideEffectClass: SideEffectClass.IRREVERSIBLE_WRITE,
    };

    const approvalRequirement: ApprovalRequirement = {
      approvalMode: ApprovalMode.HUMAN,
      requiredApproverClass: RequiredApproverClass.ADMINISTRATOR,
      approvalScope: `exec:${request.command}`,
      approvalReasonClass: ApprovalReasonClass.SIDE_EFFECT,
    };

    const rollbackPlanBase: RollbackPlan = {
      rollbackId: `rollback-${approvalId}`,
      commandId: approvalId,
      reversible: false,
      rollbackSteps: [],
      rollbackConstraints: ["shell execution is irreversible"],
      scrubRequirements: ["scrub command output, captured logs, and generated artifacts"],
    };

    const evidenceRequirements: EvidenceRequirement[] = [
      {
        evidenceId: "exec-log-1",
        evidenceKind: EvidenceKind.LOG,
        captureStage: EvidenceCaptureStage.POST_EXECUTION,
        integrityRequired: true,
      },
      {
        evidenceId: "exec-receipt-1",
        evidenceKind: EvidenceKind.RECEIPT,
        captureStage: EvidenceCaptureStage.POST_EXECUTION,
        integrityRequired: true,
      },
    ];

    const commandId = deriveCommandId({
      workspaceId,
      actorId,
      context,
      intent,
      target,
      steps: [step],
      capabilities: [capability],
      approvalRequirement,
      evidenceRequirements,
      rollbackReversible: rollbackPlanBase.reversible,
      rollbackSteps: rollbackPlanBase.rollbackSteps,
      rollbackConstraints: rollbackPlanBase.rollbackConstraints,
      rollbackScrubRequirements: rollbackPlanBase.scrubRequirements,
    });

    const rollbackPlan: RollbackPlan = {
      ...rollbackPlanBase,
      commandId,
    };

    const sourceProvenance = createSourceProvenance(
      SourceKind.PORT,
      `${request.host ?? "node"}://${approvalId}`,
      actorId,
      new Date(),
      null
    );

    return buildCommand({
      workspaceId,
      actorId,
      intent,
      target,
      context,
      steps: [step],
      capabilities: [capability],
      riskProfile,
      approvalRequirement,
      rollbackPlan,
      evidenceRequirements,
      sourceProvenance,
      createdAt: new Date(),
    });
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalExecAuthorityService: ExecAuthorityService | null = null;

export function getExecAuthorityService(): ExecAuthorityService {
  if (!globalExecAuthorityService) {
    globalExecAuthorityService = new ExecAuthorityService();
  }
  return globalExecAuthorityService;
}

export function resetExecAuthorityService(): void {
  globalExecAuthorityService = null;
}

// ============================================================================
// Convenience Functions
// ============================================================================

export async function initExecApprovalAuthority(params: {
  approvalId: string;
  request: ExecApprovalRequest;
}): Promise<ExecAuthorityRecord> {
  return getExecAuthorityService().initApprovalAuthority(params);
}

export async function prepareExecRunAuthority(params: {
  runId: string;
  request: ExecApprovalRequest;
}): Promise<ExecAuthorityRecord> {
  return getExecAuthorityService().prepareRunAuthority(params);
}

export async function resolveExecApprovalAuthority(params: {
  authority: ExecAuthorityRecord;
  approvalId: string;
  decision: "allow-once" | "allow-always" | "deny";
  resolvedBy?: string | null;
}): Promise<ExecAuthorityRecord> {
  return getExecAuthorityService().resolveApprovalAuthority(params);
}

export async function matchExecApprovalAuthority(params: {
  approvalId: string;
  authority?: ExecAuthorityRecord;
  request: ExecApprovalRequest;
  requestedByConnId?: string | null;
  requestedByDeviceId?: string | null;
  runtime: {
    nodeId?: string | null;
    connId?: string | null;
    deviceId?: string | null;
    argv: string[];
    cwd?: string | null;
    agentId?: string | null;
    sessionKey?: string | null;
    env?: Record<string, string> | null;
  };
}): Promise<ExecAuthorityMatchResult> {
  return getExecAuthorityService().matchApprovalAuthority(params);
}

export async function recordExecPostExecution(params: {
  approvalId: string;
  authority: ExecAuthorityRecord;
  request: ExecApprovalRequest;
  runId: string;
  result: {
    success: boolean;
    timedOut: boolean;
    exitCode?: number | null;
    stdout?: string;
    stderr?: string;
    error?: string | null;
  };
}): Promise<ExecPostExecutionRecord> {
  return getExecAuthorityService().recordPostExecution(params);
}

export async function consumeExecApprovalAuthority(params: {
  approvalId: string;
  authority: ExecAuthorityRecord;
  request: ExecApprovalRequest;
  runId: string;
}): Promise<{ ok: true; authority: ExecAuthorityRecord } | { ok: false; code: string; message: string; details?: Record<string, unknown> }> {
  return getExecAuthorityService().consumeApprovalAuthority(params);
}

export async function evaluateExecPolicy(params: {
  security: "deny" | "allowlist" | "full";
  ask: "off" | "on-miss" | "always";
  analysisOk: boolean;
  allowlistSatisfied: boolean;
  approvalDecision: "allow-once" | "allow-always" | null;
  approved?: boolean;
  isWindows: boolean;
  cmdInvocation: boolean;
  shellWrapperInvocation: boolean;
}): Promise<ExecPolicyDecision> {
  return getExecAuthorityService().evaluatePolicy(params);
}
