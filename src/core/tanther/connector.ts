/**
 * Tanther Function - Connector
 * 
 * Translated from Python: tanther/function/connector.py
 * 
 * Connector is the capability boundary to external systems.
 * It executes only within the declared connector capability contract.
 */

import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";
import {
  type Command,
  type CapabilityReference,
  EvidenceCaptureStage,
  EvidenceKind,
} from "./common-space.js";
import { ExecutionStatus } from "./receipt-evidence-rollback.js";
import { ProtocolName } from "./translator.js";

// ============================================================================
// Validation Helpers
// ============================================================================

function textViolation(fieldName: string, value: string): FieldViolation[] {
  if (typeof value !== "string" || !value.trim()) {
    return [{ fieldName, message: "must be a non-empty string" }];
  }
  return [];
}

function enumViolation<T extends string>(fieldName: string, value: T, enumValues: readonly T[]): FieldViolation[] {
  if (!enumValues.includes(value)) {
    return [{ fieldName, message: `must be one of ${enumValues.join(", ")}` }];
  }
  return [];
}

function textSequenceViolation(fieldName: string, values: readonly string[], allowEmpty = false): FieldViolation[] {
  const violations: FieldViolation[] = [];
  if (values.length === 0 && !allowEmpty) {
    return [{ fieldName, message: "must not be empty" }];
  }
  for (let i = 0; i < values.length; i++) {
    violations.push(...textViolation(`${fieldName}[${i}]`, values[i]));
  }
  return violations;
}

function enumSequenceViolation(fieldName: string, values: readonly ProtocolName[]): FieldViolation[] {
  const violations: FieldViolation[] = [];
  if (values.length === 0) {
    return [{ fieldName, message: "must not be empty" }];
  }
  for (let i = 0; i < values.length; i++) {
    violations.push(...enumViolation(`${fieldName}[${i}]`, values[i], Object.values(ProtocolName)));
  }
  const uniqueValues = new Set(values);
  if (uniqueValues.size !== values.length) {
    violations.push({ fieldName, message: "must contain unique protocol names" });
  }
  return violations;
}

// ============================================================================
// Connector Contract
// ============================================================================

export interface ConnectorContract {
  readonly connectorId: string;
  readonly capabilityContract: CapabilityReference;
  readonly supportedProtocols: readonly ProtocolName[];
  readonly resultShape: readonly string[];
  readonly evidenceShape: readonly EvidenceKind[];
  readonly requiredSecretRefs: readonly string[];
}

export function createConnectorContract(
  connectorId: string,
  capabilityContract: CapabilityReference,
  supportedProtocols: readonly ProtocolName[],
  resultShape: readonly string[],
  evidenceShape: readonly EvidenceKind[],
  requiredSecretRefs: readonly string[]
): ConnectorContract {
  const violations: FieldViolation[] = [
    ...textViolation("connectorId", connectorId),
    ...enumSequenceViolation("supportedProtocols", supportedProtocols),
    ...textSequenceViolation("resultShape", resultShape),
    ...textSequenceViolation("requiredSecretRefs", requiredSecretRefs, true),
  ];

  if (connectorId !== capabilityContract.connectorId) {
    violations.push({ fieldName: "connectorId", message: "must match capabilityContract.connectorId" });
  }

  if (evidenceShape.length === 0) {
    violations.push({ fieldName: "evidenceShape", message: "must not be empty" });
  }

  raiseIfViolations("ConnectorContract", violations);

  return Object.freeze({
    connectorId,
    capabilityContract,
    supportedProtocols: Object.freeze([...supportedProtocols]),
    resultShape: Object.freeze([...resultShape]),
    evidenceShape: Object.freeze([...evidenceShape]),
    requiredSecretRefs: Object.freeze([...requiredSecretRefs]),
  });
}

// ============================================================================
// Connector Evidence Material
// ============================================================================

export interface ConnectorEvidenceMaterial {
  readonly evidenceKind: EvidenceKind;
  readonly captureStage: EvidenceCaptureStage;
  readonly evidenceRef: string;
}

export function createConnectorEvidenceMaterial(
  evidenceKind: EvidenceKind,
  captureStage: EvidenceCaptureStage,
  evidenceRef: string
): ConnectorEvidenceMaterial {
  const violations = [
    ...enumViolation("evidenceKind", evidenceKind, Object.values(EvidenceKind)),
    ...enumViolation("captureStage", captureStage, Object.values(EvidenceCaptureStage)),
    ...textViolation("evidenceRef", evidenceRef),
  ];
  raiseIfViolations("ConnectorEvidenceMaterial", violations);
  return Object.freeze({ evidenceKind, captureStage, evidenceRef });
}

// ============================================================================
// Connector Execution Request
// ============================================================================

export interface ConnectorExecutionRequest {
  readonly command: Command;
  readonly stepId: string;
  readonly connectorId: string;
  readonly protocolName: ProtocolName;
  readonly secretRefs: readonly string[];
  readonly requestPayload: Record<string, unknown>;
}

export function createConnectorExecutionRequest(
  command: Command,
  stepId: string,
  connectorId: string,
  protocolName: ProtocolName,
  secretRefs: readonly string[],
  requestPayload: Record<string, unknown>
): ConnectorExecutionRequest {
  const violations = [
    ...textViolation("stepId", stepId),
    ...textViolation("connectorId", connectorId),
    ...enumViolation("protocolName", protocolName, Object.values(ProtocolName)),
    ...textSequenceViolation("secretRefs", secretRefs, true),
  ];

  if (!command || typeof command !== "object") {
    violations.push({ fieldName: "command", message: "must be a Command" });
  }

  if (!requestPayload || typeof requestPayload !== "object" || Array.isArray(requestPayload)) {
    violations.push({ fieldName: "requestPayload", message: "must be a mapping" });
  }

  raiseIfViolations("ConnectorExecutionRequest", violations);

  return Object.freeze({
    command,
    stepId,
    connectorId,
    protocolName,
    secretRefs: Object.freeze([...secretRefs]),
    requestPayload: Object.freeze({ ...requestPayload }),
  });
}

// ============================================================================
// Connector Execution Result
// ============================================================================

export interface ConnectorExecutionResult {
  readonly executionStatus: ExecutionStatus;
  readonly resultSummary: string;
  readonly evidenceMaterials: readonly ConnectorEvidenceMaterial[];
  readonly failureDetails: readonly string[];
  readonly rollbackDetails: readonly string[];
  readonly completedAt: Date;
}

export function createConnectorExecutionResult(
  executionStatus: ExecutionStatus,
  resultSummary: string,
  evidenceMaterials: readonly ConnectorEvidenceMaterial[],
  failureDetails: readonly string[],
  rollbackDetails: readonly string[],
  completedAt: Date
): ConnectorExecutionResult {
  const violations: FieldViolation[] = [
    ...enumViolation("executionStatus", executionStatus, Object.values(ExecutionStatus)),
    ...textViolation("resultSummary", resultSummary),
    ...textSequenceViolation("failureDetails", failureDetails, true),
    ...textSequenceViolation("rollbackDetails", rollbackDetails, true),
  ];

  for (let i = 0; i < evidenceMaterials.length; i++) {
    const item = evidenceMaterials[i];
    if (!item || typeof item !== "object") {
      violations.push({ fieldName: `evidenceMaterials[${i}]`, message: "must be a ConnectorEvidenceMaterial" });
    }
  }

  if (!(completedAt instanceof Date) || isNaN(completedAt.getTime())) {
    violations.push({ fieldName: "completedAt", message: "must be a valid Date" });
  }

  raiseIfViolations("ConnectorExecutionResult", violations);

  return Object.freeze({
    executionStatus,
    resultSummary,
    evidenceMaterials: Object.freeze([...evidenceMaterials]),
    failureDetails: Object.freeze([...failureDetails]),
    rollbackDetails: Object.freeze([...rollbackDetails]),
    completedAt,
  });
}

// ============================================================================
// Connector Executor Type
// ============================================================================

export type ConnectorExecutor = (request: ConnectorExecutionRequest) => ConnectorExecutionResult;

// ============================================================================
// Connector Class
// ============================================================================

export class Connector {
  readonly contract: ConnectorContract;
  private readonly executor: ConnectorExecutor;

  constructor(params: {
    contract: ConnectorContract;
    executor: ConnectorExecutor;
  }) {
    this.contract = params.contract;
    this.executor = params.executor;
  }

  execute(executionRequest: ConnectorExecutionRequest): ConnectorExecutionResult {
    const command = executionRequest.command;

    if (executionRequest.connectorId !== this.contract.connectorId) {
      throw new TantherValidationError("Connector", [{
        fieldName: "connectorId",
        message: "request connectorId must match connector contract",
      }]);
    }

    if (!this.contract.supportedProtocols.includes(executionRequest.protocolName)) {
      throw new TantherValidationError("Connector", [{
        fieldName: "protocolName",
        message: "connector does not support the requested protocol",
      }]);
    }

    // Find the step
    const step = command.steps.find((s) => s.stepId === executionRequest.stepId);
    if (step === undefined) {
      throw new TantherValidationError("Connector", [{
        fieldName: "stepId",
        message: "unknown command step for connector execution",
      }]);
    }

    // Check if connector is authorized for this step
    if (!step.requiredCapabilities.includes(executionRequest.connectorId)) {
      throw new TantherValidationError("Connector", [{
        fieldName: "connectorId",
        message: "step does not authorize this connector capability",
      }]);
    }

    // Validate secret refs
    const requestSecretSet = new Set(executionRequest.secretRefs);
    const contractSecretSet = new Set(this.contract.requiredSecretRefs);

    const undeclaredSecretRefs = [...requestSecretSet].filter((ref) => !contractSecretSet.has(ref)).toSorted();
    if (undeclaredSecretRefs.length > 0) {
      throw new TantherValidationError("Connector", [{
        fieldName: "secretRefs",
        message: `connector request uses undeclared secret refs: ${undeclaredSecretRefs.join(", ")}`,
      }]);
    }

    const missingSecretRefs = [...contractSecretSet].filter((ref) => !requestSecretSet.has(ref)).toSorted();
    if (missingSecretRefs.length > 0) {
      throw new TantherValidationError("Connector", [{
        fieldName: "secretRefs",
        message: `connector request omitted required secret refs: ${missingSecretRefs.join(", ")}`,
      }]);
    }

    // Execute
    const executionResult = this.executor(executionRequest);

    // Validate result
    if (!executionResult || typeof executionResult !== "object") {
      throw new TantherValidationError("Connector", [{
        fieldName: "executionResult",
        message: "executor must return ConnectorExecutionResult",
      }]);
    }

    // Check required result fields
    const missingResultFields = this.contract.resultShape.filter(
      (fieldName) => resultFieldMissing(executionResult, fieldName)
    );
    if (missingResultFields.length > 0) {
      throw new TantherValidationError("Connector", [{
        fieldName: "executionResult",
        message: `connector execution result omitted required fields: ${missingResultFields.join(", ")}`,
      }]);
    }

    // Check evidence for side-effecting steps
    const sideEffectKinds = new Set(["write", "execute", "rollback"]);
    if (sideEffectKinds.has(step.stepKind) && executionResult.evidenceMaterials.length === 0) {
      throw new TantherValidationError("Connector", [{
        fieldName: "evidenceMaterials",
        message: "side-effecting connector execution must return evidence",
      }]);
    }

    // Check evidence shape
    const evidenceKinds = new Set(executionResult.evidenceMaterials.map((item) => item.evidenceKind));
    const allowedEvidenceKinds = new Set(this.contract.evidenceShape);
    const hasInvalidEvidence = [...evidenceKinds].some((kind) => !allowedEvidenceKinds.has(kind));
    if (hasInvalidEvidence) {
      throw new TantherValidationError("Connector", [{
        fieldName: "evidenceMaterials",
        message: "connector returned evidence outside the declared evidence shape",
      }]);
    }

    return executionResult;
  }
}

// Factory function
export function createConnector(params: {
  contract: ConnectorContract;
  executor: ConnectorExecutor;
}): Connector {
  return new Connector(params);
}

// ============================================================================
// Helper Functions
// ============================================================================

function resultFieldMissing(executionResult: ConnectorExecutionResult, fieldName: string): boolean {
  if (!(fieldName in executionResult)) {
    return true;
  }
  const value = (executionResult as unknown as Record<string, unknown>)[fieldName];
  if (typeof value === "string") {
    return !value.trim();
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return value === null || value === undefined;
}
