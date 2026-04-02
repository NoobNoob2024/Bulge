/**
 * Tanther Core - State Controller
 * 
 * Translated from Python: tanther/core/state_controller.py
 * 
 * The State Controller owns:
 * - command identity
 * - command lifecycle
 * - approval state
 * - execution receipts
 * - replay / resume
 * - rollback markers
 * - evidence completeness
 * - idempotency
 */

import { createHash } from "node:crypto";
import { TantherValidationError, type FieldViolation } from "./errors.js";
import {
  CommandState,
  ApprovalMode,
  ApprovalDecision,
  ApproverType,
  RequiredApproverClass,
  type Command,
  type ApprovalRecord,
  commandWithAuthoritativeState,
} from "./common-space.js";
import { GuardDecision, GuardOutcome } from "./guard-contracts.js";
import {
  EvidenceCompletenessStatus,
  type EvidenceRecord,
  type ExecutionReceipt,
  type RollbackRecord,
} from "./receipt-evidence-rollback.js";

// ============================================================================
// Enums
// ============================================================================

export enum RollbackStatus {
  NOT_REQUIRED = "not_required",
  ELIGIBLE = "eligible",
  IN_PROGRESS = "in_progress",
  SUCCEEDED = "succeeded",
  FAILED = "failed",
}

export enum IdempotencyClaimStatus {
  ACTIVE = "active",
  RELEASED = "released",
  CONFLICT = "conflict",
}

// ============================================================================
// Record Types
// ============================================================================

export interface CommandStateRecord {
  readonly commandId: string;
  readonly currentState: CommandState;
  readonly stateVersion: number;
  readonly lastTransitionId: string | null;
  readonly workspaceId: string;
  readonly updatedAt: Date;
  readonly failureCount: number;
  readonly lastFailureId: string | null;
  readonly lastFailureAt: Date | null;
}

export interface StateTransition {
  readonly transitionId: string;
  readonly commandId: string;
  readonly fromState: CommandState;
  readonly toState: CommandState;
  readonly transitionReason: string;
  readonly transitionActor: string;
  readonly transitionTime: Date;
}

export interface RegistrationRecord {
  readonly registrationId: string;
  readonly commandId: string;
  readonly registrationActor: string;
  readonly registeredAt: Date;
}

export interface FailureRecord {
  readonly failureId: string;
  readonly commandId: string;
  readonly objectName: string;
  readonly operationName: string;
  readonly failureAt: Date;
  readonly violations: readonly FieldViolation[];
}

export interface ApprovalBinding {
  readonly commandId: string;
  readonly approvalId: string;
  readonly approverType: ApproverType;
  readonly approverClass: RequiredApproverClass;
  readonly approverId: string;
  readonly requiredApproverClass: RequiredApproverClass;
  readonly approvalScope: string;
  readonly boundAt: Date;
}

export interface ReceiptBinding {
  readonly commandId: string;
  readonly receiptId: string;
  readonly boundAt: Date;
  readonly evidenceComplete: boolean;
}

export interface EvidenceBinding {
  readonly commandId: string;
  readonly evidenceIds: readonly string[];
  readonly completenessStatus: EvidenceCompletenessStatus;
}

export interface RollbackBinding {
  readonly commandId: string;
  readonly rollbackId: string;
  readonly rollbackStatus: RollbackStatus;
  readonly attemptNumber: number;
}

export interface RollbackEvent {
  readonly eventId: string;
  readonly commandId: string;
  readonly rollbackId: string;
  readonly attemptNumber: number;
  readonly rollbackStatus: RollbackStatus;
  readonly recordedAt: Date;
  readonly rollbackStartedAt: Date | null;
  readonly rollbackFinishedAt: Date | null;
  readonly rollbackSummary: string;
}

export interface IdempotencyClaim {
  readonly idempotencyKey: string;
  readonly commandId: string;
  readonly claimStatus: IdempotencyClaimStatus;
}

// ============================================================================
// State Controller Class
// ============================================================================

export class StateController {
  private readonly allowedTransitions: Map<CommandState, readonly CommandState[]> = new Map([
    [CommandState.PROPOSED, [CommandState.CHECKED, CommandState.REVERSED]],
    [CommandState.CHECKED, [CommandState.APPROVED, CommandState.REVERSED]],
    [CommandState.APPROVED, [CommandState.COMMITTED, CommandState.REVERSED]],
    [CommandState.COMMITTED, [CommandState.EXECUTED, CommandState.REVERSED]],
    [CommandState.EXECUTED, [CommandState.RECORDED, CommandState.REVERSED]],
    [CommandState.RECORDED, [CommandState.REVERSED]],
    [CommandState.REVERSED, []],
  ]);

  private readonly commands: Map<string, Command> = new Map();
  private readonly stateRecords: Map<string, CommandStateRecord> = new Map();
  private readonly registrations: Map<string, RegistrationRecord> = new Map();
  private readonly transitions: Map<string, StateTransition[]> = new Map();
  private readonly approvalBindings: Map<string, ApprovalBinding> = new Map();
  private readonly receiptBindings: Map<string, ReceiptBinding> = new Map();
  private readonly evidenceBindings: Map<string, EvidenceBinding> = new Map();
  private readonly evidenceRecords: Map<string, Map<string, EvidenceRecord>> = new Map();
  private readonly rollbackBindings: Map<string, RollbackBinding> = new Map();
  private readonly rollbackEvents: Map<string, RollbackEvent[]> = new Map();
  private readonly failureRecords: Map<string, FailureRecord[]> = new Map();
  private readonly orphanFailures: Map<string, FailureRecord[]> = new Map();
  private readonly idempotencyClaimsByKey: Map<string, IdempotencyClaim> = new Map();
  private readonly idempotencyClaimsByCommand: Map<string, IdempotencyClaim> = new Map();

  /**
   * Register a new command with the state controller.
   */
  registerCommand(params: {
    command: Command;
    transitionActor: string;
    idempotencyKey?: string | null;
    registeredAt?: Date;
  }): CommandStateRecord {
    const { command, transitionActor, idempotencyKey = null, registeredAt = new Date() } = params;

    if (this.commands.has(command.commandId)) {
      this.raiseRecordedFailure({
        commandId: command.commandId,
        objectName: "StateController",
        operationName: "registerCommand",
        violations: [{ fieldName: "commandId", message: `already registered: ${command.commandId}` }],
      });
    }

    const stateRecord: CommandStateRecord = Object.freeze({
      commandId: command.commandId,
      currentState: CommandState.PROPOSED,
      stateVersion: 0,
      lastTransitionId: null,
      workspaceId: command.workspaceId,
      updatedAt: registeredAt,
      failureCount: 0,
      lastFailureId: null,
      lastFailureAt: null,
    });

    this.commands.set(command.commandId, commandWithAuthoritativeState(command, CommandState.PROPOSED, registeredAt));
    this.stateRecords.set(command.commandId, stateRecord);
    this.registrations.set(command.commandId, Object.freeze({
      registrationId: deriveRegistrationId({ commandId: command.commandId, registrationActor: transitionActor, registeredAt }),
      commandId: command.commandId,
      registrationActor: transitionActor,
      registeredAt,
    }));
    this.transitions.set(command.commandId, []);
    this.failureRecords.set(command.commandId, []);

    this.rollbackBindings.set(command.commandId, Object.freeze({
      commandId: command.commandId,
      rollbackId: command.rollbackPlan.rollbackId,
      rollbackStatus: command.rollbackPlan.reversible ? RollbackStatus.ELIGIBLE : RollbackStatus.NOT_REQUIRED,
      attemptNumber: 0,
    }));
    this.rollbackEvents.set(command.commandId, []);

    if (idempotencyKey !== null) {
      this.claimIdempotency({ idempotencyKey, commandId: command.commandId });
    }

    return stateRecord;
  }

  /**
   * Claim an idempotency key for a command.
   */
  claimIdempotency(params: { idempotencyKey: string; commandId: string }): IdempotencyClaim {
    const { idempotencyKey, commandId } = params;
    this.requireRegistered(commandId);

    if (!idempotencyKey || typeof idempotencyKey !== "string") {
      throw new TantherValidationError("IdempotencyClaim", [{ fieldName: "idempotencyKey", message: "must be a non-empty string" }]);
    }

    const existingCommandClaims = this.getIdempotencyClaimsForCommand(commandId);
    const conflictingClaims = existingCommandClaims.filter(
      (c) => c.claimStatus === IdempotencyClaimStatus.ACTIVE && c.idempotencyKey !== idempotencyKey
    );

    if (conflictingClaims.length > 0) {
      const conflictingKeys = conflictingClaims.map((c) => c.idempotencyKey).toSorted().join(", ");
      this.raiseRecordedFailure({
        commandId,
        objectName: "IdempotencyClaim",
        operationName: "claimIdempotency",
        violations: [{ fieldName: "idempotencyKey", message: `command already holds active idempotency key(s): ${conflictingKeys}` }],
      });
    }

    const existingClaim = this.idempotencyClaimsByKey.get(idempotencyKey);
    if (existingClaim !== undefined && existingClaim.commandId !== commandId) {
      this.recordFailure({
        commandId: existingClaim.commandId,
        objectName: "IdempotencyClaim",
        operationName: "claimIdempotency",
        violations: [{ fieldName: "idempotencyKey", message: `already claimed by commandId ${existingClaim.commandId}` }],
      });
      this.raiseRecordedFailure({
        commandId,
        objectName: "IdempotencyClaim",
        operationName: "claimIdempotency",
        violations: [{ fieldName: "idempotencyKey", message: `already claimed by commandId ${existingClaim.commandId}` }],
      });
    }

    if (existingClaim !== undefined && existingClaim.commandId === commandId) {
      return existingClaim;
    }

    const claim: IdempotencyClaim = Object.freeze({
      idempotencyKey,
      commandId,
      claimStatus: IdempotencyClaimStatus.ACTIVE,
    });

    this.idempotencyClaimsByKey.set(idempotencyKey, claim);
    this.idempotencyClaimsByCommand.set(commandId, claim);
    return claim;
  }

  /**
   * Release an idempotency claim.
   */
  releaseIdempotency(params: { commandId: string }): IdempotencyClaim | null {
    const { commandId } = this.requireRegistered(params.commandId);
    const existingClaims = this.getIdempotencyClaimsForCommand(commandId);

    if (existingClaims.length === 0) {
      return null;
    }

    let releasedClaim: IdempotencyClaim | null = null;
    for (const existingClaim of existingClaims) {
      const updatedClaim: IdempotencyClaim = Object.freeze({
        ...existingClaim,
        claimStatus: IdempotencyClaimStatus.RELEASED,
      });
      this.idempotencyClaimsByKey.set(updatedClaim.idempotencyKey, updatedClaim);
      releasedClaim = updatedClaim;
    }

    if (releasedClaim !== null) {
      this.idempotencyClaimsByCommand.set(commandId, releasedClaim);
    }

    return releasedClaim;
  }

  /**
   * Bind an approval record to a command.
   */
  bindApproval(params: { approvalRecord: ApprovalRecord; boundAt?: Date }): ApprovalBinding {
    const { approvalRecord, boundAt = new Date() } = params;
    const command = this.requireRegistered(approvalRecord.commandId);

    if (!approvalRecord.approvalId || typeof approvalRecord.approvalId !== "string") {
      throw new TantherValidationError("ApprovalBinding", [{ fieldName: "approvalId", message: "must be a non-empty string" }]);
    }
    if (!approvalRecord.approvalScope || typeof approvalRecord.approvalScope !== "string") {
      throw new TantherValidationError("ApprovalBinding", [{ fieldName: "approvalScope", message: "must be a non-empty string" }]);
    }

    if (this.approvalBindings.has(approvalRecord.commandId)) {
      this.raiseRecordedFailure({
        commandId: approvalRecord.commandId,
        objectName: "ApprovalBinding",
        operationName: "bindApproval",
        violations: [{ fieldName: "approvalId", message: "approval binding is immutable once bound" }],
        failureTime: boundAt,
      });
    }

    const violations: FieldViolation[] = [];

    if (command.approvalRequirement.approvalMode === ApprovalMode.NONE) {
      this.raiseRecordedFailure({
        commandId: approvalRecord.commandId,
        objectName: "ApprovalBinding",
        operationName: "bindApproval",
        violations: [{ fieldName: "commandId", message: "command does not require approval binding" }],
        failureTime: boundAt,
      });
    }

    if (approvalRecord.approvalScope !== command.approvalRequirement.approvalScope) {
      violations.push({ fieldName: "approvalScope", message: "must match command approval scope" });
    }

    if (approvalRecord.approvalDecision !== ApprovalDecision.APPROVED) {
      violations.push({ fieldName: "approvalDecision", message: "approval must be approved before binding" });
    }

    if (!approverClassMatchesType(approvalRecord.approverType, approvalRecord.approverClass)) {
      violations.push({ fieldName: "approverClass", message: "approver class must be compatible with the declared approver type" });
    }

    if (!approverSatisfiesRequirement(command.approvalRequirement.requiredApproverClass, command.approvalRequirement.approvalMode, approvalRecord.approverType, approvalRecord.approverClass)) {
      violations.push({ fieldName: "approverClass", message: "approval record approver does not satisfy the command approver contract" });
    }

    if (approvalRecord.approverId === command.actorId) {
      violations.push({ fieldName: "approverId", message: "approval approverId may not be the same as the command actorId" });
    }

    this.raiseIfFailures({
      commandId: approvalRecord.commandId,
      objectName: "ApprovalBinding",
      operationName: "bindApproval",
      violations,
      failureTime: boundAt,
    });

    const binding: ApprovalBinding = Object.freeze({
      commandId: approvalRecord.commandId,
      approvalId: approvalRecord.approvalId,
      approverType: approvalRecord.approverType,
      approverClass: approvalRecord.approverClass,
      approverId: approvalRecord.approverId,
      requiredApproverClass: command.approvalRequirement.requiredApproverClass,
      approvalScope: approvalRecord.approvalScope,
      boundAt: normalizeDatetime(boundAt),
    });

    this.approvalBindings.set(approvalRecord.commandId, binding);
    return binding;
  }

  /**
   * Bind an execution receipt to a command.
   */
  bindReceipt(params: { executionReceipt: ExecutionReceipt; boundAt?: Date }): ReceiptBinding {
    const { executionReceipt, boundAt = new Date() } = params;
    const command = this.requireRegistered(executionReceipt.commandId);
    const evidenceBinding = this.evidenceBindings.get(command.commandId);
    const evidenceRecords = this.evidenceRecords.get(command.commandId) ?? new Map();

    if (this.receiptBindings.has(executionReceipt.commandId)) {
      this.raiseRecordedFailure({
        commandId: executionReceipt.commandId,
        objectName: "ReceiptBinding",
        operationName: "bindReceipt",
        violations: [{ fieldName: "receiptId", message: "receipt binding is immutable once bound" }],
        failureTime: boundAt,
      });
    }

    const violations: FieldViolation[] = [];

    if (executionReceipt.commandId !== command.commandId) {
      violations.push({ fieldName: "commandId", message: "receipt commandId must match the bound command" });
    }

    if (!executionReceipt.fingerprintVerified) {
      violations.push({ fieldName: "fingerprintVerified", message: "receipt must carry a verified fingerprint" });
    }

    const capabilityIds = new Set(command.capabilities.map((c) => c.connectorId));
    if (!capabilityIds.has(executionReceipt.connectorId)) {
      violations.push({ fieldName: "connectorId", message: "receipt connectorId is outside the command capability scope" });
    }

    if (executionReceipt.executionStatus !== "succeeded") {
      violations.push({ fieldName: "executionStatus", message: "only succeeded execution receipts may be bound as authoritative completion proof" });
    }

    const stateRecord = this.stateRecords.get(command.commandId);
    if (stateRecord?.currentState !== CommandState.EXECUTED) {
      violations.push({ fieldName: "currentState", message: "receipt binding requires the command to already be in executed state" });
    }

    if (evidenceBinding === undefined) {
      violations.push({ fieldName: "evidenceBinding", message: "evidence must be bound before receipt binding" });
    } else {
      if (evidenceBinding.completenessStatus !== EvidenceCompletenessStatus.COMPLETE) {
        violations.push({ fieldName: "evidenceBinding", message: "authoritative receipt requires complete evidence binding" });
      }

      const boundEvidenceIds = new Set(evidenceBinding.evidenceIds);
      const receiptEvidenceIds = new Set(executionReceipt.evidenceRefs);

      const missingReceiptEvidence = [...boundEvidenceIds].filter((e) => !receiptEvidenceIds.has(e));
      if (missingReceiptEvidence.length > 0) {
        violations.push({ fieldName: "evidenceRefs", message: `receipt is missing required bound evidence references: ${missingReceiptEvidence.join(", ")}` });
      }

      const missingBoundEvidence = [...receiptEvidenceIds].filter((e) => !boundEvidenceIds.has(e));
      if (missingBoundEvidence.length > 0) {
        violations.push({ fieldName: "evidenceRefs", message: `receipt references evidence not bound in state: ${missingBoundEvidence.join(", ")}` });
      }

      for (const evidenceId of executionReceipt.evidenceRefs) {
        const evidenceRecord = evidenceRecords.get(evidenceId);
        if (evidenceRecord === undefined) {continue;}
        if (evidenceRecord.sourceConnectorId !== null && evidenceRecord.sourceConnectorId !== executionReceipt.connectorId) {
          violations.push({ fieldName: `evidenceRefs[${evidenceId}]`, message: "receipt connectorId must match the evidence source connector scope" });
        }
      }
    }

    this.raiseIfFailures({
      commandId: executionReceipt.commandId,
      objectName: "ReceiptBinding",
      operationName: "bindReceipt",
      violations,
      failureTime: boundAt,
    });

    const binding: ReceiptBinding = Object.freeze({
      commandId: executionReceipt.commandId,
      receiptId: executionReceipt.receiptId,
      boundAt: normalizeDatetime(boundAt),
      evidenceComplete: true,
    });

    this.receiptBindings.set(executionReceipt.commandId, binding);
    return binding;
  }

  /**
   * Bind evidence records to a command.
   */
  bindEvidence(params: { commandId: string; evidenceRecords: readonly EvidenceRecord[] }): EvidenceBinding {
    const { commandId, evidenceRecords } = params;
    const command = this.requireRegistered(commandId);

    if (this.evidenceBindings.has(commandId)) {
      this.raiseRecordedFailure({
        commandId,
        objectName: "EvidenceBinding",
        operationName: "bindEvidence",
        violations: [{ fieldName: "evidenceRecords", message: "evidence binding is immutable once bound" }],
      });
    }

    const normalizedRecords = Object.freeze([...evidenceRecords]);
    const expectedEvidenceIds = new Set(command.evidenceRequirements.map((e) => e.evidenceId));

    const duplicateEvidenceIds = new Map<string, number>();
    for (const record of normalizedRecords) {
      const count = duplicateEvidenceIds.get(record.evidenceId) ?? 0;
      duplicateEvidenceIds.set(record.evidenceId, count + 1);
    }

    const violations: FieldViolation[] = [];
    for (const [evidenceId, count] of duplicateEvidenceIds) {
      if (count > 1) {
        violations.push({ fieldName: "evidenceRecords", message: `duplicate evidenceId: ${evidenceId}` });
      }
    }

    const capturedEvidenceIds = new Set(normalizedRecords.map((r) => r.evidenceId));
    const missingEvidence = [...expectedEvidenceIds].filter((e) => !capturedEvidenceIds.has(e));
    if (missingEvidence.length > 0) {
      violations.push({ fieldName: "evidenceRecords", message: `missing required evidence: ${missingEvidence.join(", ")}` });
    }

    const unexpectedEvidence = [...capturedEvidenceIds].filter((e) => !expectedEvidenceIds.has(e));
    if (unexpectedEvidence.length > 0) {
      violations.push({ fieldName: "evidenceRecords", message: `unexpected evidence not in requirements: ${unexpectedEvidence.join(", ")}` });
    }

    this.raiseIfFailures({
      commandId,
      objectName: "EvidenceBinding",
      operationName: "bindEvidence",
      violations,
    });

    const binding: EvidenceBinding = Object.freeze({
      commandId,
      evidenceIds: Object.freeze([...capturedEvidenceIds]),
      completenessStatus: EvidenceCompletenessStatus.COMPLETE,
    });

    this.evidenceBindings.set(commandId, binding);
    this.evidenceRecords.set(commandId, new Map(normalizedRecords.map((r) => [r.evidenceId, r])));
    return binding;
  }

  /**
   * Transition a command to a new state.
   */
  transitionState(params: {
    commandId: string;
    toState: CommandState;
    transitionReason: string;
    transitionActor: string;
    transitionTime?: Date;
  }): CommandStateRecord {
    const { commandId, toState, transitionReason, transitionActor, transitionTime = new Date() } = params;
    const command = this.requireRegistered(commandId);
    const currentRecord = this.stateRecords.get(commandId)!;

    const allowedTargets = this.allowedTransitions.get(currentRecord.currentState) ?? [];
    if (!allowedTargets.includes(toState)) {
      this.raiseRecordedFailure({
        commandId,
        objectName: "StateTransition",
        operationName: "transitionState",
        violations: [{ fieldName: "toState", message: `transition from ${currentRecord.currentState} to ${toState} is not allowed` }],
        failureTime: transitionTime,
      });
    }

    // Validate approval requirements for transition to APPROVED
    if (toState === CommandState.APPROVED) {
      if (command.approvalRequirement.approvalMode !== ApprovalMode.NONE && !this.approvalBindings.has(commandId)) {
        this.raiseRecordedFailure({
          commandId,
          objectName: "StateTransition",
          operationName: "transitionState",
          violations: [{ fieldName: "toState", message: "cannot transition to APPROVED without approval binding" }],
          failureTime: transitionTime,
        });
      }
    }

    // Validate execution requirements for transition to EXECUTED
    if (toState === CommandState.EXECUTED) {
      if (currentRecord.currentState !== CommandState.COMMITTED) {
        this.raiseRecordedFailure({
          commandId,
          objectName: "StateTransition",
          operationName: "transitionState",
          violations: [{ fieldName: "toState", message: "can only transition to EXECUTED from COMMITTED state" }],
          failureTime: transitionTime,
        });
      }
    }

    // Validate evidence requirements for transition to RECORDED
    if (toState === CommandState.RECORDED) {
      if (!this.receiptBindings.has(commandId)) {
        this.raiseRecordedFailure({
          commandId,
          objectName: "StateTransition",
          operationName: "transitionState",
          violations: [{ fieldName: "toState", message: "cannot transition to RECORDED without receipt binding" }],
          failureTime: transitionTime,
        });
      }
    }

    const transition: StateTransition = Object.freeze({
      transitionId: deriveTransitionId({ commandId, fromState: currentRecord.currentState, toState, transitionTime }),
      commandId,
      fromState: currentRecord.currentState,
      toState,
      transitionReason,
      transitionActor,
      transitionTime: normalizeDatetime(transitionTime),
    });

    const transitions = this.transitions.get(commandId) ?? [];
    transitions.push(transition);
    this.transitions.set(commandId, transitions);

    const newRecord: CommandStateRecord = Object.freeze({
      ...currentRecord,
      currentState: toState,
      stateVersion: currentRecord.stateVersion + 1,
      lastTransitionId: transition.transitionId,
      updatedAt: normalizeDatetime(transitionTime),
    });

    this.stateRecords.set(commandId, newRecord);
    this.commands.set(commandId, commandWithAuthoritativeState(command, toState, normalizeDatetime(transitionTime)));

    return newRecord;
  }

  /**
   * Process a guard decision and update command state accordingly.
   */
  processGuardDecision(params: {
    commandId: string;
    guardDecision: GuardDecision;
    transitionActor: string;
    processedAt?: Date;
  }): CommandStateRecord {
    const { commandId, guardDecision, transitionActor, processedAt = new Date() } = params;
    const currentRecord = this.stateRecords.get(commandId);

    if (currentRecord === undefined) {
      throw new TantherValidationError("StateController", [{ fieldName: "commandId", message: `command not registered: ${commandId}` }]);
    }

    if (guardDecision.finalOutcome === GuardOutcome.BLOCK) {
      return this.transitionState({
        commandId,
        toState: CommandState.REVERSED,
        transitionReason: `guard blocked: ${guardDecision.stageResults.filter((s) => s.blocking).map((s) => s.stageName).join(", ")}`,
        transitionActor,
        transitionTime: processedAt,
      });
    }

    // Determine next state based on current state
    const nextState = this.determineNextState(currentRecord.currentState);
    if (nextState === null) {
      return currentRecord;
    }

    return this.transitionState({
      commandId,
      toState: nextState,
      transitionReason: "guard approved transition",
      transitionActor,
      transitionTime: processedAt,
    });
  }

  // ============================================================================
  // Query Methods
  // ============================================================================

  getCommand(commandId: string): Command | undefined {
    return this.commands.get(commandId);
  }

  getStateRecord(commandId: string): CommandStateRecord | undefined {
    return this.stateRecords.get(commandId);
  }

  getApprovalBinding(commandId: string): ApprovalBinding | undefined {
    return this.approvalBindings.get(commandId);
  }

  getReceiptBinding(commandId: string): ReceiptBinding | undefined {
    return this.receiptBindings.get(commandId);
  }

  getEvidenceBinding(commandId: string): EvidenceBinding | undefined {
    return this.evidenceBindings.get(commandId);
  }

  getRollbackBinding(commandId: string): RollbackBinding | undefined {
    return this.rollbackBindings.get(commandId);
  }

  getTransitions(commandId: string): readonly StateTransition[] {
    return Object.freeze([...(this.transitions.get(commandId) ?? [])]);
  }

  getFailureRecords(commandId: string): readonly FailureRecord[] {
    return Object.freeze([...(this.failureRecords.get(commandId) ?? [])]);
  }

  // ============================================================================
  // Private Methods
  // ============================================================================

  private requireRegistered(commandId: string): Command {
    const command = this.commands.get(commandId);
    if (command === undefined) {
      throw new TantherValidationError("StateController", [{ fieldName: "commandId", message: `command not registered: ${commandId}` }]);
    }
    return command;
  }

  private getIdempotencyClaimsForCommand(commandId: string): readonly IdempotencyClaim[] {
    const claim = this.idempotencyClaimsByCommand.get(commandId);
    return claim !== undefined ? [claim] : [];
  }

  private recordFailure(params: {
    commandId: string;
    objectName: string;
    operationName: string;
    violations: FieldViolation[];
    failureTime?: Date;
  }): void {
    const { commandId, objectName, operationName, violations, failureTime = new Date() } = params;
    const failureRecord: FailureRecord = Object.freeze({
      failureId: deriveFailureId({ commandId, objectName, operationName, failureAt: failureTime }),
      commandId,
      objectName,
      operationName,
      failureAt: normalizeDatetime(failureTime),
      violations: Object.freeze([...violations]),
    });

    const failures = this.failureRecords.get(commandId) ?? [];
    failures.push(failureRecord);
    this.failureRecords.set(commandId, failures);

    const stateRecord = this.stateRecords.get(commandId);
    if (stateRecord !== undefined) {
      this.stateRecords.set(commandId, Object.freeze({
        ...stateRecord,
        failureCount: stateRecord.failureCount + 1,
        lastFailureId: failureRecord.failureId,
        lastFailureAt: failureRecord.failureAt,
      }));
    } else {
      const orphanFailures = this.orphanFailures.get(commandId) ?? [];
      orphanFailures.push(failureRecord);
      this.orphanFailures.set(commandId, orphanFailures);
    }
  }

  private raiseRecordedFailure(params: {
    commandId: string;
    objectName: string;
    operationName: string;
    violations: FieldViolation[];
    failureTime?: Date;
  }): never {
    this.recordFailure(params);
    throw new TantherValidationError(params.objectName, params.violations);
  }

  private raiseIfFailures(params: {
    commandId: string;
    objectName: string;
    operationName: string;
    violations: FieldViolation[];
    failureTime?: Date;
  }): void {
    if (params.violations.length > 0) {
      this.raiseRecordedFailure(params);
    }
  }

  private determineNextState(currentState: CommandState): CommandState | null {
    const transitions: Record<CommandState, CommandState | null> = {
      [CommandState.PROPOSED]: CommandState.CHECKED,
      [CommandState.CHECKED]: CommandState.APPROVED,
      [CommandState.APPROVED]: CommandState.COMMITTED,
      [CommandState.COMMITTED]: CommandState.EXECUTED,
      [CommandState.EXECUTED]: CommandState.RECORDED,
      [CommandState.RECORDED]: null,
      [CommandState.REVERSED]: null,
    };
    return transitions[currentState] ?? null;
  }
}

// ============================================================================
// Helper Functions
// ============================================================================

function approverClassMatchesType(approverType: ApproverType, approverClass: RequiredApproverClass): boolean {
  if (approverType === ApproverType.HUMAN) {
    return [RequiredApproverClass.OPERATOR, RequiredApproverClass.ADMINISTRATOR].includes(approverClass);
  }
  if (approverType === ApproverType.SERVICE) {
    return approverClass === RequiredApproverClass.GOVERNANCE_SERVICE;
  }
  return approverClass === RequiredApproverClass.NONE;
}

function approverSatisfiesRequirement(
  requiredApproverClass: RequiredApproverClass,
  approvalMode: ApprovalMode,
  approverType: ApproverType,
  approverClass: RequiredApproverClass
): boolean {
  if (approvalMode === ApprovalMode.NONE) {
    return true;
  }
  if (!approverClassMatchesType(approverType, approverClass)) {
    return false;
  }
  const classRank: Record<RequiredApproverClass, number> = {
    [RequiredApproverClass.NONE]: 0,
    [RequiredApproverClass.OPERATOR]: 1,
    [RequiredApproverClass.ADMINISTRATOR]: 2,
    [RequiredApproverClass.GOVERNANCE_SERVICE]: 3,
  };
  return classRank[approverClass] >= classRank[requiredApproverClass];
}

function normalizeDatetime(value: Date): Date {
  if (!(value instanceof Date) || isNaN(value.getTime())) {
    throw new TantherValidationError("DateTime", [{ fieldName: "value", message: "must be a valid Date" }]);
  }
  return value;
}

function deriveRegistrationId(params: { commandId: string; registrationActor: string; registeredAt: Date }): string {
  const digestSource = [params.commandId, params.registrationActor, params.registeredAt.toISOString()].join("|");
  return `reg_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;
}

function deriveTransitionId(params: { commandId: string; fromState: CommandState; toState: CommandState; transitionTime: Date }): string {
  const digestSource = [params.commandId, params.fromState, params.toState, params.transitionTime.toISOString()].join("|");
  return `tr_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;
}

function deriveFailureId(params: { commandId: string; objectName: string; operationName: string; failureAt: Date }): string {
  const digestSource = [params.commandId, params.objectName, params.operationName, params.failureAt.toISOString()].join("|");
  return `fail_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;
}

// Factory function
export function createStateController(): StateController {
  return new StateController();
}
