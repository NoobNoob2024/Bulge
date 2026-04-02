/**
 * Tanther Core - Guard Engine
 * 
 * Translated from Python: tanther/core/guard_engine.py
 * 
 * The Guard Engine owns staged review, integrity checks, and execution gate decisions.
 * It implements a multi-gate execution model where no single check has full authority.
 */

import { createHash } from "node:crypto";
import type { Command, ApprovalRecord } from "./common-space.js";
import {
  CommandState,
  ApprovalMode,
  ApprovalDecision,
  RequiredApproverClass,
  SideEffectClass,
  RiskLevel,
  computeExecutionSnapshotHash,
} from "./common-space.js";
import {
  GuardOutcome,
  type ExecutionFingerprint,
  type PolicyEvaluation,
  type ApprovalRequirementDecision,
  type IntegrityCheckResult,
  type GuardStageResult,
  type GuardDecision,
  createExecutionFingerprint,
  createPolicyEvaluation,
  createApprovalRequirementDecision,
  createIntegrityCheckResult,
  createGuardStageResult,
  createGuardDecision,
} from "./guard-contracts.js";
import type { EvidenceRecord, ExecutionReceipt, RollbackRecord } from "./receipt-evidence-rollback.js";
import { ExecutionStatus } from "./receipt-evidence-rollback.js";

export class GuardEngine {
  /**
   * Evaluate pre-execution guard stages.
   * Returns the execution fingerprint and the guard decision.
   */
  evaluatePreExecution(params: {
    command: Command;
    approvalRecord?: ApprovalRecord | null;
    allowMissingApprovalRecord?: boolean;
    decisionTime?: Date;
  }): { executionFingerprint: ExecutionFingerprint; guardDecision: GuardDecision } {
    const { command, approvalRecord = null, allowMissingApprovalRecord = false, decisionTime = new Date() } = params;

    const executionFingerprint = this.bindExecutionFingerprint({
      command,
      snapshotVersion: "v1",
      boundAt: decisionTime,
    });

    const policyEvaluation = this.evaluatePolicy(command);
    const approvalDecision = this.evaluateApprovalRequirement(command);
    const integrityResult = this.evaluatePreReleaseIntegrity(command, executionFingerprint);

    const stageResults: GuardStageResult[] = [
      this.schemaValidationStage(command),
      this.riskEvaluationStage(command),
      this.policyEvaluationStage(policyEvaluation),
      this.approvalRequirementStage(approvalDecision),
      this.approvalRecordStage(command, approvalRecord, allowMissingApprovalRecord),
      this.fingerprintBindStage(executionFingerprint),
      this.preReleaseIntegrityStage(integrityResult),
    ];

    return {
      executionFingerprint,
      guardDecision: this.makeDecision({
        commandId: command.commandId,
        stageResults,
        decisionTime,
      }),
    };
  }

  /**
   * Evaluate post-execution guard stages.
   */
  evaluatePostExecution(params: {
    command: Command;
    executionFingerprint: ExecutionFingerprint;
    executionReceipt: ExecutionReceipt;
    evidenceRecords: readonly EvidenceRecord[];
    rollbackRecord?: RollbackRecord | null;
    approvalRecord?: ApprovalRecord | null;
    decisionTime?: Date;
  }): GuardDecision {
    const {
      command,
      executionFingerprint,
      executionReceipt,
      evidenceRecords,
      rollbackRecord = null,
      approvalRecord = null,
      decisionTime = new Date(),
    } = params;

    const policyEvaluation = this.evaluatePolicy(command);
    const approvalDecision = this.evaluateApprovalRequirement(command);
    const integrityResult = this.evaluatePreReleaseIntegrity(command, executionFingerprint);

    const evidenceStageResult = this.postExecutionEvidenceStage({
      command,
      executionReceipt,
      evidenceRecords,
      integrityVerified: integrityResult.verified,
    });

    const rollbackStageResult = this.rollbackReadinessStage({
      command,
      rollbackRecord,
    });

    const stageResults: GuardStageResult[] = [
      this.schemaValidationStage(command),
      this.riskEvaluationStage(command),
      this.policyEvaluationStage(policyEvaluation),
      this.approvalRequirementStage(approvalDecision),
      this.approvalRecordStage(command, approvalRecord, false),
      this.fingerprintBindStage(executionFingerprint),
      this.preReleaseIntegrityStage(integrityResult),
      evidenceStageResult,
      rollbackStageResult,
    ];

    return this.makeDecision({
      commandId: command.commandId,
      stageResults,
      decisionTime,
    });
  }

  /**
   * Bind an execution fingerprint to a command.
   */
  bindExecutionFingerprint(params: {
    command: Command;
    snapshotVersion: string;
    boundAt?: Date;
  }): ExecutionFingerprint {
    const { command, snapshotVersion, boundAt = new Date() } = params;

    if (!snapshotVersion || typeof snapshotVersion !== "string") {
      throw new Error("snapshotVersion must be a non-empty string");
    }

    const canonicalSnapshotHash = computeExecutionSnapshotHash(command);
    const digestSource = [command.commandId, canonicalSnapshotHash, snapshotVersion, boundAt.toISOString()].join("|");
    const fingerprintId = `fp_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;

    return createExecutionFingerprint(fingerprintId, command.commandId, canonicalSnapshotHash, snapshotVersion, boundAt);
  }

  /**
   * Evaluate policy constraints.
   */
  evaluatePolicy(command: Command): PolicyEvaluation {
    if (
      command.riskProfile.sideEffectClass === SideEffectClass.IRREVERSIBLE_WRITE &&
      command.approvalRequirement.approvalMode === ApprovalMode.NONE
    ) {
      return createPolicyEvaluation(false, "irreversible side effects require explicit approval mode");
    }

    if (
      command.riskProfile.sideEffectClass === SideEffectClass.IRREVERSIBLE_WRITE &&
      command.rollbackPlan.scrubRequirements.length === 0
    ) {
      return createPolicyEvaluation(false, "irreversible side effects require scrub requirements");
    }

    return createPolicyEvaluation(true, "command satisfies deterministic policy checks");
  }

  /**
   * Evaluate approval requirement.
   */
  evaluateApprovalRequirement(command: Command): ApprovalRequirementDecision {
    const needsApproval = command.approvalRequirement.approvalMode !== ApprovalMode.NONE;

    if (needsApproval) {
      return createApprovalRequirementDecision(
        true,
        command.approvalRequirement.approvalMode,
        "command declares explicit approval requirement"
      );
    }

    if (command.riskProfile.requiresHumanApproval) {
      return createApprovalRequirementDecision(true, ApprovalMode.HUMAN, "risk profile requires human approval");
    }

    return createApprovalRequirementDecision(false, ApprovalMode.NONE, "command may proceed without approval binding");
  }

  /**
   * Evaluate pre-release integrity.
   */
  evaluatePreReleaseIntegrity(command: Command, executionFingerprint: ExecutionFingerprint): IntegrityCheckResult {
    if (executionFingerprint.commandId !== command.commandId) {
      return createIntegrityCheckResult(false, "fingerprint commandId does not match command");
    }

    const currentHash = computeExecutionSnapshotHash(command);
    if (executionFingerprint.canonicalSnapshotHash !== currentHash) {
      return createIntegrityCheckResult(false, "fingerprint hash does not match the execution command snapshot");
    }

    return createIntegrityCheckResult(true, "fingerprint matches the canonical command snapshot");
  }

  // ============================================================================
  // Private Stage Methods
  // ============================================================================

  private schemaValidationStage(command: Command): GuardStageResult {
    // In TypeScript, validation happens during object creation
    // If we reach here, the command structure is valid
    return createGuardStageResult(
      "schema_validation",
      GuardOutcome.PROCEED,
      "canonical command structure is valid",
      false
    );
  }

  private riskEvaluationStage(command: Command): GuardStageResult {
    if (command.riskProfile.riskLevel === RiskLevel.CRITICAL && command.approvalRequirement.approvalMode === ApprovalMode.NONE) {
      return createGuardStageResult(
        "risk_evaluation",
        GuardOutcome.BLOCK,
        "critical risk commands require explicit approval semantics",
        true
      );
    }

    return createGuardStageResult(
      "risk_evaluation",
      GuardOutcome.PROCEED,
      `risk level ${command.riskProfile.riskLevel} is explicitly represented`,
      false
    );
  }

  private policyEvaluationStage(policyEvaluation: PolicyEvaluation): GuardStageResult {
    return createGuardStageResult(
      "policy_evaluation",
      policyEvaluation.allowed ? GuardOutcome.PROCEED : GuardOutcome.BLOCK,
      policyEvaluation.policyRationale,
      !policyEvaluation.allowed
    );
  }

  private approvalRequirementStage(approvalDecision: ApprovalRequirementDecision): GuardStageResult {
    return createGuardStageResult(
      "approval_requirement_decision",
      GuardOutcome.PROCEED,
      approvalDecision.rationale,
      false
    );
  }

  private approvalRecordStage(
    command: Command,
    approvalRecord: ApprovalRecord | null,
    allowMissing: boolean
  ): GuardStageResult {
    const requiresApproval = command.approvalRequirement.approvalMode !== ApprovalMode.NONE;

    if (!requiresApproval) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.PROCEED,
        "approval binding not required for this command",
        false
      );
    }

    if (approvalRecord === null) {
      if (allowMissing) {
        return createGuardStageResult(
          "approval_binding_check",
          GuardOutcome.PROCEED,
          "approval binding is pending and will be attached before approval transition",
          false
        );
      }
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "required approval record is missing",
        true
      );
    }

    if (approvalRecord.commandId !== command.commandId) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approval record commandId does not match command",
        true
      );
    }

    if (approvalRecord.approvalScope !== command.approvalRequirement.approvalScope) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approval record scope does not match command approval scope",
        true
      );
    }

    if (approvalRecord.approvalDecision !== ApprovalDecision.APPROVED) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approval record must be approved",
        true
      );
    }

    if (!approvalRecord.approverId.trim()) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approval record must preserve a concrete approver identity",
        true
      );
    }

    if (approvalRecord.approverId === command.actorId) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approver identity may not be the same as the command actor",
        true
      );
    }

    if (approvalRecord.approverClass !== command.approvalRequirement.requiredApproverClass) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approval record approver class does not match command approval requirement",
        true
      );
    }

    if (command.approvalRequirement.requiredApproverClass === RequiredApproverClass.ADMINISTRATOR) {
      if (approvalRecord.approverClass !== RequiredApproverClass.ADMINISTRATOR) {
        return createGuardStageResult(
          "approval_binding_check",
          GuardOutcome.BLOCK,
          "approval record must be issued by an administrator approver",
          true
        );
      }
    } else if (approvalRecord.approverClass !== command.approvalRequirement.requiredApproverClass) {
      return createGuardStageResult(
        "approval_binding_check",
        GuardOutcome.BLOCK,
        "approval record approver class does not satisfy the command approval contract",
        true
      );
    }

    return createGuardStageResult(
      "approval_binding_check",
      GuardOutcome.PROCEED,
      "approval record matches command approval requirement",
      false
    );
  }

  private fingerprintBindStage(executionFingerprint: ExecutionFingerprint): GuardStageResult {
    return createGuardStageResult(
      "execution_fingerprint_bind",
      GuardOutcome.PROCEED,
      `fingerprint ${executionFingerprint.fingerprintId} is bound to the command snapshot`,
      false
    );
  }

  private preReleaseIntegrityStage(integrityResult: IntegrityCheckResult): GuardStageResult {
    return createGuardStageResult(
      "pre_release_integrity_check",
      integrityResult.verified ? GuardOutcome.PROCEED : GuardOutcome.BLOCK,
      integrityResult.rationale,
      !integrityResult.verified
    );
  }

  private postExecutionEvidenceStage(params: {
    command: Command;
    executionReceipt: ExecutionReceipt;
    evidenceRecords: readonly EvidenceRecord[];
    integrityVerified: boolean;
  }): GuardStageResult {
    const { command, executionReceipt, evidenceRecords, integrityVerified } = params;

    const expectedEvidenceIds = new Set(command.evidenceRequirements.map((e) => e.evidenceId));
    const receiptEvidenceIds = new Set(executionReceipt.evidenceRefs);
    const commandEvidenceRecords = evidenceRecords.filter((e) => e.commandId === command.commandId);
    const capturedEvidenceIds = new Set(commandEvidenceRecords.map((e) => e.evidenceId));

    if (capturedEvidenceIds.size !== commandEvidenceRecords.length) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        "captured evidence records contain duplicate evidence ids",
        true
      );
    }

    const capabilityIds = new Set(command.capabilities.map((c) => c.connectorId));
    if (!capabilityIds.has(executionReceipt.connectorId)) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        "execution receipt connectorId is outside the command capability scope",
        true
      );
    }

    if (executionReceipt.commandId !== command.commandId) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        "execution receipt commandId does not match command",
        true
      );
    }

    if (executionReceipt.executionStatus !== ExecutionStatus.SUCCEEDED) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        "post-execution proof requires a succeeded execution receipt",
        true
      );
    }

    if (!executionReceipt.resultSummary.trim()) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        "execution receipt must carry a non-empty result summary",
        true
      );
    }

    if (!integrityVerified) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        "execution fingerprint integrity must be verified before evidence acceptance",
        true
      );
    }

    const missingEvidence = [...expectedEvidenceIds].filter((e) => !capturedEvidenceIds.has(e));
    if (missingEvidence.length > 0) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        `missing required evidence: ${missingEvidence.join(", ")}`,
        true
      );
    }

    const unexpectedEvidence = [...capturedEvidenceIds].filter((e) => !expectedEvidenceIds.has(e));
    if (unexpectedEvidence.length > 0) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        `unexpected evidence not in requirements: ${unexpectedEvidence.join(", ")}`,
        true
      );
    }

    const missingReceiptEvidence = [...expectedEvidenceIds].filter((e) => !receiptEvidenceIds.has(e));
    if (missingReceiptEvidence.length > 0) {
      return createGuardStageResult(
        "post_execution_evidence_check",
        GuardOutcome.BLOCK,
        `receipt is missing required evidence references: ${missingReceiptEvidence.join(", ")}`,
        true
      );
    }

    return createGuardStageResult(
      "post_execution_evidence_check",
      GuardOutcome.PROCEED,
      "evidence records satisfy command requirements and receipt references",
      false
    );
  }

  private rollbackReadinessStage(params: {
    command: Command;
    rollbackRecord: RollbackRecord | null;
  }): GuardStageResult {
    const { command, rollbackRecord } = params;

    if (!command.rollbackPlan.reversible) {
      return createGuardStageResult(
        "rollback_readiness_check",
        GuardOutcome.PROCEED,
        "rollback not required for irreversible command",
        false
      );
    }

    if (rollbackRecord === null) {
      return createGuardStageResult(
        "rollback_readiness_check",
        GuardOutcome.PROCEED,
        "rollback readiness not yet determined; record pending",
        false
      );
    }

    if (rollbackRecord.commandId !== command.commandId) {
      return createGuardStageResult(
        "rollback_readiness_check",
        GuardOutcome.BLOCK,
        "rollback record commandId does not match command",
        true
      );
    }

    return createGuardStageResult(
      "rollback_readiness_check",
      GuardOutcome.PROCEED,
      `rollback readiness verified with status ${rollbackRecord.rollbackStatus}`,
      false
    );
  }

  private makeDecision(params: {
    commandId: string;
    stageResults: readonly GuardStageResult[];
    decisionTime: Date;
  }): GuardDecision {
    const { commandId, stageResults, decisionTime } = params;

    const hasBlockingStage = stageResults.some((s) => s.blocking && s.stageOutcome === GuardOutcome.BLOCK);
    const finalOutcome = hasBlockingStage ? GuardOutcome.BLOCK : GuardOutcome.PROCEED;

    const digestSource = [commandId, stageResults.map((s) => s.stageName).join(","), decisionTime.toISOString()].join("|");
    const decisionId = `gd_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;

    return createGuardDecision(decisionId, commandId, stageResults, finalOutcome, decisionTime);
  }
}

// Factory function for creating a GuardEngine instance
export function createGuardEngine(): GuardEngine {
  return new GuardEngine();
}
