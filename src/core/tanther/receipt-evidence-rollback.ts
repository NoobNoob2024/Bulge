/**
 * Tanther Core - Structured proof contracts for execution, evidence, and rollback
 * 
 * Translated from Python: tanther/core/receipt_evidence_rollback.py
 * 
 * This module defines:
 * - ExecutionReceipt: Proof of command execution
 * - EvidenceRecord: Structured evidence capture
 * - RollbackRecord: Rollback execution tracking
 */

import { createHash } from "node:crypto";
import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";
import { EvidenceCaptureStage, EvidenceKind } from "./common-space.js";

export enum EvidenceCompletenessStatus {
  INCOMPLETE = "incomplete",
  COMPLETE = "complete",
}

// ============================================================================
// Enums
// ============================================================================

export enum ExecutionStatus {
  SUCCEEDED = "succeeded",
  FAILED = "failed",
  PARTIAL = "partial",
  REJECTED = "rejected",
}

export enum RollbackExecutionStatus {
  SUCCEEDED = "succeeded",
  FAILED = "failed",
  IN_PROGRESS = "in_progress",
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

function optionalTextViolation(fieldName: string, value: string | null | undefined): FieldViolation[] {
  if (value === null || value === undefined) {
    return [];
  }
  return textViolation(fieldName, value);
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

function optionalDatetimeViolation(fieldName: string, value: Date | null | undefined): FieldViolation[] {
  if (value === null || value === undefined) {
    return [];
  }
  return datetimeViolation(fieldName, value);
}

function enumViolation<T extends string>(fieldName: string, value: T, enumValues: readonly T[]): FieldViolation[] {
  if (!enumValues.includes(value)) {
    return [{ fieldName, message: `must be one of ${enumValues.join(", ")}` }];
  }
  return [];
}

function uniqueTextSequence(fieldName: string, values: readonly string[], allowEmpty: boolean): FieldViolation[] {
  const violations: FieldViolation[] = [];
  if (values.length === 0 && !allowEmpty) {
    violations.push({ fieldName, message: "must not be empty" });
    return violations;
  }
  for (let i = 0; i < values.length; i++) {
    violations.push(...textViolation(`${fieldName}[${i}]`, values[i]));
  }
  const uniqueValues = new Set(values);
  if (uniqueValues.size !== values.length) {
    violations.push({ fieldName, message: "must contain unique values" });
  }
  return violations;
}

// ============================================================================
// Core Types
// ============================================================================

export interface ExecutionReceipt {
  readonly receiptId: string;
  readonly commandId: string;
  readonly connectorId: string;
  readonly executionStatus: ExecutionStatus;
  readonly startedAt: Date;
  readonly finishedAt: Date;
  readonly resultSummary: string;
  readonly evidenceRefs: readonly string[];
  readonly fingerprintVerified: boolean;
}

export function createExecutionReceipt(
  receiptId: string,
  commandId: string,
  connectorId: string,
  executionStatus: ExecutionStatus,
  startedAt: Date,
  finishedAt: Date,
  resultSummary: string,
  evidenceRefs: readonly string[],
  fingerprintVerified: boolean
): ExecutionReceipt {
  const violations: FieldViolation[] = [
    ...textViolation("receiptId", receiptId),
    ...textViolation("commandId", commandId),
    ...textViolation("connectorId", connectorId),
    ...enumViolation("executionStatus", executionStatus, Object.values(ExecutionStatus)),
    ...textViolation("resultSummary", resultSummary),
    ...datetimeViolation("startedAt", startedAt),
    ...datetimeViolation("finishedAt", finishedAt),
    ...boolViolation("fingerprintVerified", fingerprintVerified),
  ];

  violations.push(...uniqueTextSequence("evidenceRefs", evidenceRefs, false));

  if (finishedAt < startedAt) {
    violations.push({ fieldName: "finishedAt", message: "must not be earlier than startedAt" });
  }

  if (executionStatus === ExecutionStatus.REJECTED && fingerprintVerified) {
    violations.push({
      fieldName: "fingerprintVerified",
      message: "rejected execution receipts may not claim a verified execution fingerprint",
    });
  }

  if (executionStatus === ExecutionStatus.SUCCEEDED && !fingerprintVerified) {
    violations.push({
      fieldName: "fingerprintVerified",
      message: "succeeded execution receipts must carry a verified execution fingerprint",
    });
  }

  raiseIfViolations("ExecutionReceipt", violations);

  return Object.freeze({
    receiptId, commandId, connectorId, executionStatus,
    startedAt, finishedAt, resultSummary,
    evidenceRefs: Object.freeze([...evidenceRefs]),
    fingerprintVerified,
  });
}

export interface EvidenceRecord {
  readonly evidenceId: string;
  readonly commandId: string;
  readonly evidenceKind: EvidenceKind;
  readonly captureStage: EvidenceCaptureStage;
  readonly sourceConnectorId: string | null;
  readonly stepId: string | null;
  readonly evidenceRef: string;
  readonly capturedAt: Date;
  readonly integrityHash: string | null;
}

export function createEvidenceRecord(
  evidenceId: string,
  commandId: string,
  evidenceKind: EvidenceKind,
  captureStage: EvidenceCaptureStage,
  evidenceRef: string,
  capturedAt: Date,
  sourceConnectorId?: string | null,
  stepId?: string | null,
  integrityHash?: string | null
): EvidenceRecord {
  const violations: FieldViolation[] = [
    ...textViolation("evidenceId", evidenceId),
    ...textViolation("commandId", commandId),
    ...enumViolation("evidenceKind", evidenceKind, Object.values(EvidenceKind)),
    ...enumViolation("captureStage", captureStage, Object.values(EvidenceCaptureStage)),
    ...textViolation("evidenceRef", evidenceRef),
    ...datetimeViolation("capturedAt", capturedAt),
    ...optionalTextViolation("sourceConnectorId", sourceConnectorId ?? null),
    ...optionalTextViolation("stepId", stepId ?? null),
    ...optionalTextViolation("integrityHash", integrityHash ?? null),
  ];

  raiseIfViolations("EvidenceRecord", violations);

  const record = Object.freeze({
    evidenceId, commandId, evidenceKind, captureStage,
    sourceConnectorId: sourceConnectorId ?? null,
    stepId: stepId ?? null,
    evidenceRef, capturedAt,
    integrityHash: integrityHash ?? null,
  });

  if (integrityHash !== undefined && integrityHash !== null) {
    if (!verifyEvidenceIntegrity(record)) {
      throw new TantherValidationError("EvidenceRecord", [{
        fieldName: "integrityHash",
        message: "does not match the authoritative evidence digest",
      }]);
    }
  }

  return record;
}

export interface RollbackRecord {
  readonly rollbackId: string;
  readonly commandId: string;
  readonly rollbackStatus: RollbackExecutionStatus;
  readonly rollbackStartedAt: Date | null;
  readonly rollbackFinishedAt: Date | null;
  readonly rollbackSummary: string;
  readonly scrubCompleted: boolean;
}

export function createRollbackRecord(
  rollbackId: string,
  commandId: string,
  rollbackStatus: RollbackExecutionStatus,
  rollbackSummary: string,
  scrubCompleted: boolean,
  rollbackStartedAt?: Date | null,
  rollbackFinishedAt?: Date | null
): RollbackRecord {
  const violations: FieldViolation[] = [
    ...textViolation("rollbackId", rollbackId),
    ...textViolation("commandId", commandId),
    ...enumViolation("rollbackStatus", rollbackStatus, Object.values(RollbackExecutionStatus)),
    ...textViolation("rollbackSummary", rollbackSummary),
    ...boolViolation("scrubCompleted", scrubCompleted),
  ];

  if (rollbackStartedAt !== undefined && rollbackStartedAt !== null) {
    violations.push(...datetimeViolation("rollbackStartedAt", rollbackStartedAt));
  }
  if (rollbackFinishedAt !== undefined && rollbackFinishedAt !== null) {
    violations.push(...datetimeViolation("rollbackFinishedAt", rollbackFinishedAt));
  }

  if (
    rollbackStartedAt !== undefined &&
    rollbackStartedAt !== null &&
    rollbackFinishedAt !== undefined &&
    rollbackFinishedAt !== null &&
    rollbackFinishedAt < rollbackStartedAt
  ) {
    violations.push({ fieldName: "rollbackFinishedAt", message: "must not be earlier than rollbackStartedAt" });
  }

  if (rollbackStatus === RollbackExecutionStatus.IN_PROGRESS) {
    if (rollbackStartedAt === undefined || rollbackStartedAt === null) {
      violations.push({ fieldName: "rollbackStartedAt", message: "must exist when rollback status is in_progress" });
    }
    if (rollbackFinishedAt !== undefined && rollbackFinishedAt !== null) {
      violations.push({ fieldName: "rollbackFinishedAt", message: "must be empty while rollback is in_progress" });
    }
    if (scrubCompleted) {
      violations.push({ fieldName: "scrubCompleted", message: "must be false while rollback is in_progress" });
    }
  } else {
    if (rollbackStartedAt === undefined || rollbackStartedAt === null || rollbackFinishedAt === undefined || rollbackFinishedAt === null) {
      violations.push({
        fieldName: "rollbackFinishedAt",
        message: "completed rollback records must include both start and finish times",
      });
    }
  }

  if (rollbackStatus === RollbackExecutionStatus.SUCCEEDED && !scrubCompleted) {
    violations.push({ fieldName: "scrubCompleted", message: "must be true when rollback status is succeeded" });
  }

  raiseIfViolations("RollbackRecord", violations);

  return Object.freeze({
    rollbackId, commandId, rollbackStatus,
    rollbackStartedAt: rollbackStartedAt ?? null,
    rollbackFinishedAt: rollbackFinishedAt ?? null,
    rollbackSummary, scrubCompleted,
  });
}

// ============================================================================
// Normalization Functions
// ============================================================================

export interface NormalizeExecutionReceiptParams {
  commandId: string;
  connectorId: string;
  executionStatus: ExecutionStatus;
  startedAt: Date;
  finishedAt: Date;
  resultSummary: string;
  evidenceRefs: readonly string[];
  fingerprintVerified: boolean;
}

export function normalizeExecutionReceipt(params: NormalizeExecutionReceiptParams): ExecutionReceipt {
  const normalizedStartedAt = normalizeDatetime(params.startedAt);
  const normalizedFinishedAt = normalizeDatetime(params.finishedAt);
  const normalizedEvidenceRefs = Object.freeze([...params.evidenceRefs]);

  const violations: FieldViolation[] = [
    ...textViolation("commandId", params.commandId),
    ...textViolation("connectorId", params.connectorId),
    ...enumViolation("executionStatus", params.executionStatus, Object.values(ExecutionStatus)),
    ...textViolation("resultSummary", params.resultSummary),
    ...uniqueTextSequence("evidenceRefs", normalizedEvidenceRefs, false),
    ...boolViolation("fingerprintVerified", params.fingerprintVerified),
  ];

  raiseIfViolations("ExecutionReceipt", violations);

  const receiptId = deriveReceiptId({
    commandId: params.commandId,
    connectorId: params.connectorId,
    executionStatus: params.executionStatus,
    startedAt: normalizedStartedAt,
    finishedAt: normalizedFinishedAt,
    resultSummary: params.resultSummary,
    evidenceRefs: normalizedEvidenceRefs,
    fingerprintVerified: params.fingerprintVerified,
  });

  return createExecutionReceipt(
    receiptId,
    params.commandId,
    params.connectorId,
    params.executionStatus,
    normalizedStartedAt,
    normalizedFinishedAt,
    params.resultSummary,
    normalizedEvidenceRefs,
    params.fingerprintVerified
  );
}

export type EvidenceItem =
  | readonly [string, EvidenceKind, EvidenceCaptureStage, string | null, string | null, string]
  | readonly [EvidenceKind, EvidenceCaptureStage, string | null, string | null, string];

export interface CaptureEvidenceRecordsParams {
  commandId: string;
  evidenceItems: readonly EvidenceItem[];
  capturedAt: Date;
}

export function captureEvidenceRecords(params: CaptureEvidenceRecordsParams): readonly EvidenceRecord[] {
  const normalizedCapturedAt = normalizeDatetime(params.capturedAt);

  if (params.evidenceItems.length === 0) {
    throw new TantherValidationError("EvidenceRecord", [{ fieldName: "evidenceItems", message: "must not be empty" }]);
  }

  const evidenceRecords: EvidenceRecord[] = [];

  for (let index = 0; index < params.evidenceItems.length; index++) {
    const item = params.evidenceItems[index];
    let evidenceId: string;
    let evidenceKind: EvidenceKind;
    let captureStage: EvidenceCaptureStage;
    let sourceConnectorId: string | null;
    let stepId: string | null;
    let evidenceRef: string;

    if (item.length === 6) {
      [evidenceId, evidenceKind, captureStage, sourceConnectorId, stepId, evidenceRef] = item;
    } else {
      [evidenceKind, captureStage, sourceConnectorId, stepId, evidenceRef] = item;
      evidenceId = deriveEvidenceId(params.commandId, evidenceKind, evidenceRef, index + 1);
    }

    raiseIfViolations("EvidenceRecord", [...textViolation("evidenceRef", evidenceRef)]);

    const integrityHash = deriveIntegrityHash({
      commandId: params.commandId,
      evidenceKind,
      captureStage,
      sourceConnectorId,
      stepId,
      evidenceRef,
      capturedAt: normalizedCapturedAt,
    });

    evidenceRecords.push(createEvidenceRecord(
      evidenceId,
      params.commandId,
      evidenceKind,
      captureStage,
      evidenceRef,
      normalizedCapturedAt,
      sourceConnectorId,
      stepId,
      integrityHash
    ));
  }

  return Object.freeze(evidenceRecords);
}

export interface NormalizeRollbackRecordParams {
  rollbackId: string;
  commandId: string;
  rollbackStatus: RollbackExecutionStatus;
  rollbackStartedAt: Date | null;
  rollbackFinishedAt: Date | null;
  rollbackSummary: string;
  scrubCompleted: boolean;
}

export function normalizeRollbackRecord(params: NormalizeRollbackRecordParams): RollbackRecord {
  return createRollbackRecord(
    params.rollbackId,
    params.commandId,
    params.rollbackStatus,
    params.rollbackSummary,
    params.scrubCompleted,
    params.rollbackStartedAt,
    params.rollbackFinishedAt
  );
}

// ============================================================================
// Integrity Verification
// ============================================================================

export function verifyEvidenceIntegrity(evidenceRecord: EvidenceRecord): boolean {
  if (evidenceRecord.integrityHash === null) {
    return false;
  }

  const expectedIntegrityHash = deriveIntegrityHash({
    commandId: evidenceRecord.commandId,
    evidenceKind: evidenceRecord.evidenceKind,
    captureStage: evidenceRecord.captureStage,
    sourceConnectorId: evidenceRecord.sourceConnectorId,
    stepId: evidenceRecord.stepId,
    evidenceRef: evidenceRecord.evidenceRef,
    capturedAt: evidenceRecord.capturedAt,
  });

  return evidenceRecord.integrityHash === expectedIntegrityHash;
}

// ============================================================================
// ID Derivation
// ============================================================================

interface DeriveReceiptIdParams {
  commandId: string;
  connectorId: string;
  executionStatus: ExecutionStatus;
  startedAt: Date;
  finishedAt: Date;
  resultSummary: string;
  evidenceRefs: readonly string[];
  fingerprintVerified: boolean;
}

function deriveReceiptId(params: DeriveReceiptIdParams): string {
  const digestSource = [
    params.commandId,
    params.connectorId,
    params.executionStatus,
    params.startedAt.toISOString(),
    params.finishedAt.toISOString(),
    params.resultSummary,
    [...params.evidenceRefs].toSorted().join(","),
    String(params.fingerprintVerified),
  ].join("|");

  return `rcpt_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;
}

function deriveEvidenceId(commandId: string, evidenceKind: EvidenceKind, evidenceRef: string, index: number): string {
  const digestSource = [commandId, evidenceKind, evidenceRef, String(index)].join("|");
  return `evd_${createHash("sha256").update(digestSource, "utf-8").digest("hex").slice(0, 16)}`;
}

interface DeriveIntegrityHashParams {
  commandId: string;
  evidenceKind: EvidenceKind;
  captureStage: EvidenceCaptureStage;
  sourceConnectorId: string | null;
  stepId: string | null;
  evidenceRef: string;
  capturedAt: Date;
}

function deriveIntegrityHash(params: DeriveIntegrityHashParams): string {
  const digestSource = [
    params.commandId,
    params.evidenceKind,
    params.captureStage,
    params.sourceConnectorId ?? "",
    params.stepId ?? "",
    params.evidenceRef,
    params.capturedAt.toISOString(),
  ].join("|");

  return createHash("sha256").update(digestSource, "utf-8").digest("hex");
}

// ============================================================================
// Utilities
// ============================================================================

function normalizeDatetime(value: Date): Date {
  if (!(value instanceof Date) || isNaN(value.getTime())) {
    throw new TantherValidationError("DateTime", [{ fieldName: "value", message: "must be a valid Date" }]);
  }
  return value;
}
