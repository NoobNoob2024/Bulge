/**
 * Tanther Core - Shared typed guard contracts consumed across Core modules
 * 
 * Translated from Python: tanther/core/guard_contracts.py
 */

import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";
import { ApprovalMode } from "./common-space.js";

export const PRE_EXECUTION_STAGE_SEQUENCE = [
  "schema_validation",
  "risk_evaluation",
  "policy_evaluation",
  "approval_requirement_decision",
  "approval_binding_check",
  "execution_fingerprint_bind",
  "pre_release_integrity_check",
] as const;

export const POST_EXECUTION_STAGE_SEQUENCE = [
  ...PRE_EXECUTION_STAGE_SEQUENCE,
  "post_execution_evidence_check",
  "rollback_readiness_check",
] as const;

export enum GuardOutcome {
  PROCEED = "proceed",
  BLOCK = "block",
}

// ============================================================================
// Validation Helpers
// ============================================================================

function textViolation(fieldName: string, value: string): FieldViolation[] {
  if (typeof value !== "string" || !value.trim()) {
    return [{ fieldName, message: "must be a non-empty string" }];
  }
  return [];
}

function boolViolation(fieldName: string, value: boolean): FieldViolation[] {
  if (typeof value !== "boolean") {
    return [{ fieldName, message: "must be a boolean" }];
  }
  return [];
}

function datetimeViolation(fieldName: string, value: Date): FieldViolation[] {
  if (!(value instanceof Date) || isNaN(value.getTime())) {
    return [{ fieldName, message: "must be a valid Date" }];
  }
  return [];
}

function enumViolation<T extends string>(fieldName: string, value: T, enumValues: readonly T[]): FieldViolation[] {
  if (!enumValues.includes(value)) {
    return [{ fieldName, message: `must be one of ${enumValues.join(", ")}` }];
  }
  return [];
}

// ============================================================================
// Core Guard Types
// ============================================================================

export interface ExecutionFingerprint {
  readonly fingerprintId: string;
  readonly commandId: string;
  readonly canonicalSnapshotHash: string;
  readonly snapshotVersion: string;
  readonly boundAt: Date;
}

export function createExecutionFingerprint(
  fingerprintId: string,
  commandId: string,
  canonicalSnapshotHash: string,
  snapshotVersion: string,
  boundAt: Date
): ExecutionFingerprint {
  const violations = [
    ...textViolation("fingerprintId", fingerprintId),
    ...textViolation("commandId", commandId),
    ...textViolation("canonicalSnapshotHash", canonicalSnapshotHash),
    ...textViolation("snapshotVersion", snapshotVersion),
    ...datetimeViolation("boundAt", boundAt),
  ];
  raiseIfViolations("ExecutionFingerprint", violations);
  return Object.freeze({ fingerprintId, commandId, canonicalSnapshotHash, snapshotVersion, boundAt });
}

export interface PolicyEvaluation {
  readonly allowed: boolean;
  readonly policyRationale: string;
}

export function createPolicyEvaluation(allowed: boolean, policyRationale: string): PolicyEvaluation {
  const violations = [
    ...boolViolation("allowed", allowed),
    ...textViolation("policyRationale", policyRationale),
  ];
  raiseIfViolations("PolicyEvaluation", violations);
  return Object.freeze({ allowed, policyRationale });
}

export interface ApprovalRequirementDecision {
  readonly approvalRequired: boolean;
  readonly approvalMode: ApprovalMode;
  readonly rationale: string;
}

export function createApprovalRequirementDecision(
  approvalRequired: boolean,
  approvalMode: ApprovalMode,
  rationale: string
): ApprovalRequirementDecision {
  const violations = [
    ...boolViolation("approvalRequired", approvalRequired),
    ...enumViolation("approvalMode", approvalMode, Object.values(ApprovalMode)),
    ...textViolation("rationale", rationale),
  ];
  raiseIfViolations("ApprovalRequirementDecision", violations);
  return Object.freeze({ approvalRequired, approvalMode, rationale });
}

export interface IntegrityCheckResult {
  readonly verified: boolean;
  readonly rationale: string;
}

export function createIntegrityCheckResult(verified: boolean, rationale: string): IntegrityCheckResult {
  const violations = [
    ...boolViolation("verified", verified),
    ...textViolation("rationale", rationale),
  ];
  raiseIfViolations("IntegrityCheckResult", violations);
  return Object.freeze({ verified, rationale });
}

export interface GuardStageResult {
  readonly stageName: string;
  readonly stageOutcome: GuardOutcome;
  readonly rationale: string;
  readonly blocking: boolean;
}

export function createGuardStageResult(
  stageName: string,
  stageOutcome: GuardOutcome,
  rationale: string,
  blocking: boolean
): GuardStageResult {
  const violations = [
    ...textViolation("stageName", stageName),
    ...enumViolation("stageOutcome", stageOutcome, Object.values(GuardOutcome)),
    ...textViolation("rationale", rationale),
    ...boolViolation("blocking", blocking),
  ];
  raiseIfViolations("GuardStageResult", violations);
  return Object.freeze({ stageName, stageOutcome, rationale, blocking });
}

export interface GuardDecision {
  readonly decisionId: string;
  readonly commandId: string;
  readonly stageResults: readonly GuardStageResult[];
  readonly finalOutcome: GuardOutcome;
  readonly decisionTime: Date;
}

export function createGuardDecision(
  decisionId: string,
  commandId: string,
  stageResults: readonly GuardStageResult[],
  finalOutcome: GuardOutcome,
  decisionTime: Date
): GuardDecision {
  const violations: FieldViolation[] = [
    ...textViolation("decisionId", decisionId),
    ...textViolation("commandId", commandId),
    ...enumViolation("finalOutcome", finalOutcome, Object.values(GuardOutcome)),
    ...datetimeViolation("decisionTime", decisionTime),
  ];

  if (!Array.isArray(stageResults)) {
    violations.push({ fieldName: "stageResults", message: "must be an array of GuardStageResult" });
  } else {
    const stageNames: string[] = [];
    for (let i = 0; i < stageResults.length; i++) {
      const stageResult = stageResults[i];
      // Basic check - in real implementation we'd validate the shape more thoroughly
      if (!stageResult || typeof stageResult !== "object") {
        violations.push({ fieldName: `stageResults[${i}]`, message: "must be a GuardStageResult" });
        continue;
      }
      if (stageResult.stageName) {
        stageNames.push(stageResult.stageName);
      }
    }
    if (new Set(stageNames).size !== stageNames.length) {
      violations.push({ fieldName: "stageResults", message: "must contain unique stage names" });
    }
  }

  raiseIfViolations("GuardDecision", violations);
  return Object.freeze({
    decisionId, commandId,
    stageResults: Object.freeze([...stageResults]),
    finalOutcome, decisionTime,
  });
}
