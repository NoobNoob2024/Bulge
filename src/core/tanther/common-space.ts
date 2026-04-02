/**
 * Tanther Core - Common Space contracts and command behavior
 * 
 * Translated from Python: tanther/core/common_space.py
 * 
 * Common Space is the internal command language and authoritative semantic space.
 * It is the single language for models, agents, translators, connectors, ports,
 * state controller, and audit/evidence.
 */

import { createHash } from "node:crypto";
import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";

// ============================================================================
// Enums
// ============================================================================

export enum CommandState {
  PROPOSED = "proposed",
  CHECKED = "checked",
  APPROVED = "approved",
  COMMITTED = "committed",
  EXECUTED = "executed",
  RECORDED = "recorded",
  REVERSED = "reversed",
}

export enum IntentType {
  OPERATE = "operate",
  INSPECT = "inspect",
  MODIFY = "modify",
  ROLLBACK = "rollback",
}

export enum SensitivityLevel {
  LOW = "low",
  MODERATE = "moderate",
  HIGH = "high",
  CRITICAL = "critical",
}

export enum TargetType {
  SERVICE = "service",
  WORKSPACE_RESOURCE = "workspace_resource",
  CONNECTOR_RESOURCE = "connector_resource",
  SYSTEM_BOUNDARY = "system_boundary",
}

// ============================================================================
// Execution Policy Types (migrated from infra/exec-approvals)
// ============================================================================

/** Execution host type - where the command will run */
export type ExecHost = "sandbox" | "gateway" | "node";

/** Security level for execution */
export type ExecSecurity = "deny" | "allowlist" | "full";

/** When to ask for approval */
export type ExecAsk = "off" | "on-miss" | "always";

/** Normalization helpers */
export function normalizeExecHost(value?: string | null): ExecHost | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "sandbox" || normalized === "gateway" || normalized === "node") {
    return normalized;
  }
  return null;
}

export function normalizeExecSecurity(value?: string | null): ExecSecurity | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "deny" || normalized === "allowlist" || normalized === "full") {
    return normalized;
  }
  return null;
}

export function normalizeExecAsk(value?: string | null): ExecAsk | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "off" || normalized === "on-miss" || normalized === "always") {
    return normalized;
  }
  return null;
}

export enum StepKind {
  READ = "read",
  WRITE = "write",
  EXECUTE = "execute",
  VERIFY = "verify",
  ROLLBACK = "rollback",
}

export enum CapabilityClass {
  READ = "read",
  WRITE = "write",
  EXECUTE = "execute",
  EXPORT = "export",
}

export enum InteractionMode {
  SYNCHRONOUS = "synchronous",
  ASYNCHRONOUS = "asynchronous",
  STREAMING = "streaming",
}

export enum TrustClass {
  SANDBOXED = "sandboxed",
  SCOPED = "scoped",
  PRIVILEGED = "privileged",
}

export enum ReversibilityHint {
  FULLY_REVERSIBLE = "fully_reversible",
  PARTIALLY_REVERSIBLE = "partially_reversible",
  IRREVERSIBLE = "irreversible",
}

export enum RiskLevel {
  LOW = "low",
  MODERATE = "moderate",
  HIGH = "high",
  CRITICAL = "critical",
}

export enum SideEffectClass {
  NONE = "none",
  OBSERVATIONAL = "observational",
  REVERSIBLE_WRITE = "reversible_write",
  IRREVERSIBLE_WRITE = "irreversible_write",
}

export enum ApprovalMode {
  NONE = "none",
  HUMAN = "human",
  SERVICE = "service",
}

export enum RequiredApproverClass {
  NONE = "none",
  OPERATOR = "operator",
  ADMINISTRATOR = "administrator",
  GOVERNANCE_SERVICE = "governance_service",
}

export enum ApprovalReasonClass {
  LOW_RISK = "low_risk",
  SENSITIVE_TARGET = "sensitive_target",
  SIDE_EFFECT = "side_effect",
  HIGH_IMPACT = "high_impact",
}

export enum ApproverType {
  HUMAN = "human",
  SERVICE = "service",
}

export enum ApprovalDecision {
  APPROVED = "approved",
  REJECTED = "rejected",
}

export enum EvidenceKind {
  LOG = "log",
  SNAPSHOT = "snapshot",
  RECEIPT = "receipt",
  CHECKSUM = "checksum",
}

export enum EvidenceCaptureStage {
  PRE_EXECUTION = "pre_execution",
  DURING_EXECUTION = "during_execution",
  POST_EXECUTION = "post_execution",
}

export enum SourceKind {
  HUMAN = "human",
  AGENT = "agent",
  MODEL = "model",
  PORT = "port",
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

function enumViolation<T extends string>(fieldName: string, value: T, enumValues: readonly T[]): FieldViolation[] {
  if (!enumValues.includes(value)) {
    return [{ fieldName, message: `must be one of ${enumValues.join(", ")}` }];
  }
  return [];
}

function nonEmptyUniqueTextSequence(fieldName: string, values: readonly string[], allowEmpty: boolean): FieldViolation[] {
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

function riskLevelRank(level: RiskLevel): number {
  const ranks: Record<RiskLevel, number> = {
    [RiskLevel.LOW]: 0,
    [RiskLevel.MODERATE]: 1,
    [RiskLevel.HIGH]: 2,
    [RiskLevel.CRITICAL]: 3,
  };
  return ranks[level];
}

function approvalModeRank(mode: ApprovalMode): number {
  const ranks: Record<ApprovalMode, number> = {
    [ApprovalMode.NONE]: 0,
    [ApprovalMode.HUMAN]: 1,
    [ApprovalMode.SERVICE]: 2,
  };
  return ranks[mode];
}

function approverClassRank(cls: RequiredApproverClass): number {
  const ranks: Record<RequiredApproverClass, number> = {
    [RequiredApproverClass.NONE]: 0,
    [RequiredApproverClass.OPERATOR]: 1,
    [RequiredApproverClass.ADMINISTRATOR]: 2,
    [RequiredApproverClass.GOVERNANCE_SERVICE]: 3,
  };
  return ranks[cls];
}

function defaultStepKindsForCapability(capabilityClass: CapabilityClass): StepKind[] {
  const defaults: Record<CapabilityClass, StepKind[]> = {
    [CapabilityClass.READ]: [StepKind.READ, StepKind.VERIFY],
    [CapabilityClass.WRITE]: [StepKind.WRITE, StepKind.VERIFY],
    [CapabilityClass.EXECUTE]: [StepKind.EXECUTE, StepKind.VERIFY],
    [CapabilityClass.EXPORT]: [StepKind.READ, StepKind.EXECUTE],
  };
  return defaults[capabilityClass] ?? [];
}

function defaultEvidenceKindsForCapability(capabilityClass: CapabilityClass): EvidenceKind[] {
  const defaults: Record<CapabilityClass, EvidenceKind[]> = {
    [CapabilityClass.READ]: [EvidenceKind.LOG],
    [CapabilityClass.WRITE]: [EvidenceKind.LOG, EvidenceKind.SNAPSHOT],
    [CapabilityClass.EXECUTE]: [EvidenceKind.LOG, EvidenceKind.RECEIPT],
    [CapabilityClass.EXPORT]: [EvidenceKind.LOG, EvidenceKind.CHECKSUM],
  };
  return defaults[capabilityClass] ?? [];
}

// ============================================================================
// Core Data Types
// ============================================================================

export interface CommandIntent {
  readonly intentType: IntentType;
  readonly intentSummary: string;
  readonly expectedOutcome: string;
  readonly sensitivityLevel: SensitivityLevel;
}

export function createCommandIntent(
  intentType: IntentType,
  intentSummary: string,
  expectedOutcome: string,
  sensitivityLevel: SensitivityLevel
): CommandIntent {
  const violations = [
    ...enumViolation("intentType", intentType, Object.values(IntentType)),
    ...textViolation("intentSummary", intentSummary),
    ...textViolation("expectedOutcome", expectedOutcome),
    ...enumViolation("sensitivityLevel", sensitivityLevel, Object.values(SensitivityLevel)),
  ];
  raiseIfViolations("CommandIntent", violations);
  return Object.freeze({ intentType, intentSummary, expectedOutcome, sensitivityLevel });
}

export interface CommandTarget {
  readonly targetType: TargetType;
  readonly targetRef: string;
  readonly scopeRef: string;
}

export function createCommandTarget(
  targetType: TargetType,
  targetRef: string,
  scopeRef: string
): CommandTarget {
  const violations = [
    ...enumViolation("targetType", targetType, Object.values(TargetType)),
    ...textViolation("targetRef", targetRef),
    ...textViolation("scopeRef", scopeRef),
  ];
  raiseIfViolations("CommandTarget", violations);
  return Object.freeze({ targetType, targetRef, scopeRef });
}

export interface CommandContext {
  readonly requestId: string;
  readonly sessionId: string | null;
  readonly traceId: string | null;
  readonly originPort: string;
  readonly originProtocol: string;
}

export function createCommandContext(
  requestId: string,
  originPort: string,
  originProtocol: string,
  sessionId?: string | null,
  traceId?: string | null
): CommandContext {
  const violations = [
    ...textViolation("requestId", requestId),
    ...textViolation("originPort", originPort),
    ...textViolation("originProtocol", originProtocol),
    ...optionalTextViolation("sessionId", sessionId ?? null),
    ...optionalTextViolation("traceId", traceId ?? null),
  ];
  raiseIfViolations("CommandContext", violations);
  return Object.freeze({ requestId, sessionId: sessionId ?? null, traceId: traceId ?? null, originPort, originProtocol });
}

export interface CommandStep {
  readonly stepId: string;
  readonly stepKind: StepKind;
  readonly stepDescription: string;
  readonly dependsOn: readonly string[];
  readonly requestedEffect: string;
  readonly requiredCapabilities: readonly string[];
  readonly expectedEvidence: readonly string[];
}

export function createCommandStep(
  stepId: string,
  stepKind: StepKind,
  stepDescription: string,
  dependsOn: readonly string[],
  requestedEffect: string,
  requiredCapabilities: readonly string[],
  expectedEvidence: readonly string[]
): CommandStep {
  const violations: FieldViolation[] = [
    ...textViolation("stepId", stepId),
    ...enumViolation("stepKind", stepKind, Object.values(StepKind)),
    ...textViolation("stepDescription", stepDescription),
    ...textViolation("requestedEffect", requestedEffect),
  ];
  violations.push(...nonEmptyUniqueTextSequence("dependsOn", dependsOn, true));
  violations.push(...nonEmptyUniqueTextSequence("requiredCapabilities", requiredCapabilities, false));
  violations.push(...nonEmptyUniqueTextSequence("expectedEvidence", expectedEvidence, false));
  if (dependsOn.includes(stepId)) {
    violations.push({ fieldName: "dependsOn", message: "may not depend on itself" });
  }
  raiseIfViolations("CommandStep", violations);
  return Object.freeze({
    stepId,
    stepKind,
    stepDescription,
    dependsOn: Object.freeze([...dependsOn]),
    requestedEffect,
    requiredCapabilities: Object.freeze([...requiredCapabilities]),
    expectedEvidence: Object.freeze([...expectedEvidence]),
  });
}

export interface CapabilityReference {
  readonly connectorId: string;
  readonly capabilityClass: CapabilityClass;
  readonly targetClass: TargetType;
  readonly interactionMode: InteractionMode;
  readonly trustClass: TrustClass;
  readonly secretScope: string;
  readonly reversibilityHint: ReversibilityHint;
  readonly workflowCompatible: boolean;
  readonly subagentCompatible: boolean;
  readonly allowedStepKinds: readonly StepKind[];
  readonly resultEvidenceKinds: readonly EvidenceKind[];
  readonly minimumRiskLevel: RiskLevel;
  readonly minimumApprovalMode: ApprovalMode;
  readonly minimumRequiredApproverClass: RequiredApproverClass;
}

export interface CapabilityReferenceOptions {
  workflowCompatible?: boolean;
  subagentCompatible?: boolean;
  allowedStepKinds?: readonly StepKind[];
  resultEvidenceKinds?: readonly EvidenceKind[];
  minimumRiskLevel?: RiskLevel;
  minimumApprovalMode?: ApprovalMode;
  minimumRequiredApproverClass?: RequiredApproverClass;
}

export function createCapabilityReference(
  connectorId: string,
  capabilityClass: CapabilityClass,
  targetClass: TargetType,
  interactionMode: InteractionMode,
  trustClass: TrustClass,
  secretScope: string,
  reversibilityHint: ReversibilityHint,
  options: CapabilityReferenceOptions = {}
): CapabilityReference {
  const {
    workflowCompatible = false,
    subagentCompatible = false,
    allowedStepKinds = [],
    resultEvidenceKinds = [],
    minimumRiskLevel = RiskLevel.LOW,
    minimumApprovalMode = ApprovalMode.NONE,
    minimumRequiredApproverClass = RequiredApproverClass.NONE,
  } = options;

  const violations: FieldViolation[] = [
    ...textViolation("connectorId", connectorId),
    ...enumViolation("capabilityClass", capabilityClass, Object.values(CapabilityClass)),
    ...enumViolation("targetClass", targetClass, Object.values(TargetType)),
    ...enumViolation("interactionMode", interactionMode, Object.values(InteractionMode)),
    ...enumViolation("trustClass", trustClass, Object.values(TrustClass)),
    ...textViolation("secretScope", secretScope),
    ...enumViolation("reversibilityHint", reversibilityHint, Object.values(ReversibilityHint)),
    ...boolViolation("workflowCompatible", workflowCompatible),
    ...boolViolation("subagentCompatible", subagentCompatible),
    ...enumViolation("minimumRiskLevel", minimumRiskLevel, Object.values(RiskLevel)),
    ...enumViolation("minimumApprovalMode", minimumApprovalMode, Object.values(ApprovalMode)),
    ...enumViolation("minimumRequiredApproverClass", minimumRequiredApproverClass, Object.values(RequiredApproverClass)),
  ];

  for (let i = 0; i < allowedStepKinds.length; i++) {
    violations.push(...enumViolation(`allowedStepKinds[${i}]`, allowedStepKinds[i], Object.values(StepKind)));
  }
  for (let i = 0; i < resultEvidenceKinds.length; i++) {
    violations.push(...enumViolation(`resultEvidenceKinds[${i}]`, resultEvidenceKinds[i], Object.values(EvidenceKind)));
  }

  if (minimumApprovalMode === ApprovalMode.NONE && minimumRequiredApproverClass !== RequiredApproverClass.NONE) {
    violations.push({
      fieldName: "minimumRequiredApproverClass",
      message: "must be none when minimumApprovalMode is none",
    });
  } else if (minimumApprovalMode !== ApprovalMode.NONE && minimumRequiredApproverClass === RequiredApproverClass.NONE) {
    violations.push({
      fieldName: "minimumRequiredApproverClass",
      message: "must name an approver class when minimumApprovalMode requires approval",
    });
  }

  raiseIfViolations("CapabilityReference", violations);

  return Object.freeze({
    connectorId,
    capabilityClass,
    targetClass,
    interactionMode,
    trustClass,
    secretScope,
    reversibilityHint,
    workflowCompatible,
    subagentCompatible,
    allowedStepKinds: Object.freeze([...allowedStepKinds]),
    resultEvidenceKinds: Object.freeze([...resultEvidenceKinds]),
    minimumRiskLevel,
    minimumApprovalMode,
    minimumRequiredApproverClass,
  });
}

export function getSupportedStepKinds(capability: CapabilityReference): readonly StepKind[] {
  if (capability.allowedStepKinds.length > 0) {
    return capability.allowedStepKinds;
  }
  return Object.freeze(defaultStepKindsForCapability(capability.capabilityClass));
}

export function getRequiredResultEvidenceKinds(capability: CapabilityReference): readonly EvidenceKind[] {
  if (capability.resultEvidenceKinds.length > 0) {
    return capability.resultEvidenceKinds;
  }
  return Object.freeze(defaultEvidenceKindsForCapability(capability.capabilityClass));
}

export interface RiskProfile {
  readonly riskLevel: RiskLevel;
  readonly riskFactors: readonly string[];
  readonly requiresHumanApproval: boolean;
  readonly sideEffectClass: SideEffectClass;
}

export function createRiskProfile(
  riskLevel: RiskLevel,
  riskFactors: readonly string[],
  requiresHumanApproval: boolean,
  sideEffectClass: SideEffectClass
): RiskProfile {
  const violations = [
    ...enumViolation("riskLevel", riskLevel, Object.values(RiskLevel)),
    ...nonEmptyUniqueTextSequence("riskFactors", riskFactors, false),
    ...boolViolation("requiresHumanApproval", requiresHumanApproval),
    ...enumViolation("sideEffectClass", sideEffectClass, Object.values(SideEffectClass)),
  ];
  raiseIfViolations("RiskProfile", violations);
  return Object.freeze({
    riskLevel,
    riskFactors: Object.freeze([...riskFactors]),
    requiresHumanApproval,
    sideEffectClass,
  });
}

export interface ApprovalRequirement {
  readonly approvalMode: ApprovalMode;
  readonly requiredApproverClass: RequiredApproverClass;
  readonly approvalScope: string;
  readonly approvalReasonClass: ApprovalReasonClass;
}

export function createApprovalRequirement(
  approvalMode: ApprovalMode,
  requiredApproverClass: RequiredApproverClass,
  approvalScope: string,
  approvalReasonClass: ApprovalReasonClass
): ApprovalRequirement {
  const violations: FieldViolation[] = [
    ...enumViolation("approvalMode", approvalMode, Object.values(ApprovalMode)),
    ...enumViolation("requiredApproverClass", requiredApproverClass, Object.values(RequiredApproverClass)),
    ...textViolation("approvalScope", approvalScope),
    ...enumViolation("approvalReasonClass", approvalReasonClass, Object.values(ApprovalReasonClass)),
  ];

  if (approvalMode === ApprovalMode.NONE && requiredApproverClass !== RequiredApproverClass.NONE) {
    violations.push({
      fieldName: "requiredApproverClass",
      message: "must be none when approvalMode is none",
    });
  } else if (approvalMode !== ApprovalMode.NONE && requiredApproverClass === RequiredApproverClass.NONE) {
    violations.push({
      fieldName: "requiredApproverClass",
      message: "must not be none when approvalMode requires approval",
    });
  }

  raiseIfViolations("ApprovalRequirement", violations);
  return Object.freeze({ approvalMode, requiredApproverClass, approvalScope, approvalReasonClass });
}

export interface ApprovalRecord {
  readonly approvalId: string;
  readonly commandId: string;
  readonly approverType: ApproverType;
  readonly approverClass: RequiredApproverClass;
  readonly approverId: string;
  readonly approvalScope: string;
  readonly approvalDecision: ApprovalDecision;
  readonly approvalReason: string;
  readonly approvedAt: Date;
}

export function createApprovalRecord(
  approvalId: string,
  commandId: string,
  approverType: ApproverType,
  approverClass: RequiredApproverClass,
  approverId: string,
  approvalScope: string,
  approvalDecision: ApprovalDecision,
  approvalReason: string,
  approvedAt: Date
): ApprovalRecord {
  const violations = [
    ...textViolation("approvalId", approvalId),
    ...textViolation("commandId", commandId),
    ...enumViolation("approverType", approverType, Object.values(ApproverType)),
    ...enumViolation("approverClass", approverClass, Object.values(RequiredApproverClass)),
    ...textViolation("approverId", approverId),
    ...textViolation("approvalScope", approvalScope),
    ...enumViolation("approvalDecision", approvalDecision, Object.values(ApprovalDecision)),
    ...textViolation("approvalReason", approvalReason),
    ...datetimeViolation("approvedAt", approvedAt),
  ];
  raiseIfViolations("ApprovalRecord", violations);
  return Object.freeze({
    approvalId, commandId, approverType, approverClass, approverId,
    approvalScope, approvalDecision, approvalReason, approvedAt,
  });
}

export interface RollbackPlan {
  readonly rollbackId: string;
  readonly commandId: string;
  readonly reversible: boolean;
  readonly rollbackSteps: readonly string[];
  readonly rollbackConstraints: readonly string[];
  readonly scrubRequirements: readonly string[];
}

export function createRollbackPlan(
  rollbackId: string,
  commandId: string,
  reversible: boolean,
  rollbackSteps: readonly string[],
  rollbackConstraints: readonly string[],
  scrubRequirements: readonly string[]
): RollbackPlan {
  const violations: FieldViolation[] = [
    ...textViolation("rollbackId", rollbackId),
    ...textViolation("commandId", commandId),
    ...boolViolation("reversible", reversible),
  ];
  violations.push(...nonEmptyUniqueTextSequence("rollbackSteps", rollbackSteps, true));
  violations.push(...nonEmptyUniqueTextSequence("rollbackConstraints", rollbackConstraints, true));
  violations.push(...nonEmptyUniqueTextSequence("scrubRequirements", scrubRequirements, true));

  if (reversible && rollbackSteps.length === 0) {
    violations.push({ fieldName: "rollbackSteps", message: "must declare rollback steps when reversible is true" });
  }
  if (!reversible && rollbackSteps.length > 0) {
    violations.push({ fieldName: "rollbackSteps", message: "must be empty when reversible is false" });
  }

  raiseIfViolations("RollbackPlan", violations);
  return Object.freeze({
    rollbackId, commandId, reversible,
    rollbackSteps: Object.freeze([...rollbackSteps]),
    rollbackConstraints: Object.freeze([...rollbackConstraints]),
    scrubRequirements: Object.freeze([...scrubRequirements]),
  });
}

export interface EvidenceRequirement {
  readonly evidenceId: string;
  readonly evidenceKind: EvidenceKind;
  readonly captureStage: EvidenceCaptureStage;
  readonly integrityRequired: boolean;
}

export function createEvidenceRequirement(
  evidenceId: string,
  evidenceKind: EvidenceKind,
  captureStage: EvidenceCaptureStage,
  integrityRequired: boolean
): EvidenceRequirement {
  const violations = [
    ...textViolation("evidenceId", evidenceId),
    ...enumViolation("evidenceKind", evidenceKind, Object.values(EvidenceKind)),
    ...enumViolation("captureStage", captureStage, Object.values(EvidenceCaptureStage)),
    ...boolViolation("integrityRequired", integrityRequired),
  ];
  raiseIfViolations("EvidenceRequirement", violations);
  return Object.freeze({ evidenceId, evidenceKind, captureStage, integrityRequired });
}

export interface SourceProvenance {
  readonly sourceKind: SourceKind;
  readonly sourceRef: string;
  readonly submittedBy: string;
  readonly submittedAt: Date;
  readonly authoredOriginHint: string | null;
}

export function createSourceProvenance(
  sourceKind: SourceKind,
  sourceRef: string,
  submittedBy: string,
  submittedAt: Date,
  authoredOriginHint?: string | null
): SourceProvenance {
  const violations = [
    ...enumViolation("sourceKind", sourceKind, Object.values(SourceKind)),
    ...textViolation("sourceRef", sourceRef),
    ...textViolation("submittedBy", submittedBy),
    ...datetimeViolation("submittedAt", submittedAt),
    ...optionalTextViolation("authoredOriginHint", authoredOriginHint ?? null),
  ];
  raiseIfViolations("SourceProvenance", violations);
  return Object.freeze({
    sourceKind, sourceRef, submittedBy, submittedAt,
    authoredOriginHint: authoredOriginHint ?? null,
  });
}

// ============================================================================
// Command (The Core Canonical Object)
// ============================================================================

export interface Command {
  readonly commandId: string;
  readonly workspaceId: string;
  readonly actorId: string;
  readonly intent: CommandIntent;
  readonly target: CommandTarget;
  readonly context: CommandContext;
  readonly steps: readonly CommandStep[];
  readonly capabilities: readonly CapabilityReference[];
  readonly riskProfile: RiskProfile;
  readonly approvalRequirement: ApprovalRequirement;
  readonly rollbackPlan: RollbackPlan;
  readonly evidenceRequirements: readonly EvidenceRequirement[];
  readonly sourceProvenance: SourceProvenance;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly currentState: CommandState;
}

export interface CommandOptions {
  currentState?: CommandState;
}

export function createCommand(
  commandId: string,
  workspaceId: string,
  actorId: string,
  intent: CommandIntent,
  target: CommandTarget,
  context: CommandContext,
  steps: readonly CommandStep[],
  capabilities: readonly CapabilityReference[],
  riskProfile: RiskProfile,
  approvalRequirement: ApprovalRequirement,
  rollbackPlan: RollbackPlan,
  evidenceRequirements: readonly EvidenceRequirement[],
  sourceProvenance: SourceProvenance,
  createdAt: Date,
  updatedAt: Date,
  options: CommandOptions = {}
): Command {
  const currentState = options.currentState ?? CommandState.PROPOSED;

  const violations: FieldViolation[] = [
    ...textViolation("commandId", commandId),
    ...textViolation("workspaceId", workspaceId),
    ...textViolation("actorId", actorId),
    ...enumViolation("currentState", currentState, Object.values(CommandState)),
    ...datetimeViolation("createdAt", createdAt),
    ...datetimeViolation("updatedAt", updatedAt),
  ];

  violations.push(...nonEmptyUniqueTextSequence("steps", steps.map((s) => s.stepId), false));
  violations.push(...nonEmptyUniqueTextSequence("capabilities", capabilities.map((c) => c.connectorId), false));
  violations.push(...nonEmptyUniqueTextSequence("evidenceRequirements", evidenceRequirements.map((e) => e.evidenceId), false));

  if (updatedAt < createdAt) {
    violations.push({ fieldName: "updatedAt", message: "must not be earlier than createdAt" });
  }
  if (rollbackPlan.commandId !== commandId) {
    violations.push({ fieldName: "rollbackPlan.commandId", message: "must match the authoritative commandId" });
  }
  if (riskProfile.sideEffectClass === SideEffectClass.OBSERVATIONAL && rollbackPlan.reversible) {
    violations.push({
      fieldName: "rollbackPlan.reversible",
      message: "observational commands may not declare reversible rollback semantics",
    });
  }
  if (riskProfile.requiresHumanApproval && approvalRequirement.approvalMode === ApprovalMode.NONE) {
    violations.push({
      fieldName: "approvalRequirement.approvalMode",
      message: "must require approval when riskProfile.requiresHumanApproval is true",
    });
  }
  if (requiresApproval({ approvalRequirement } as Command) && approvalRequirement.requiredApproverClass === RequiredApproverClass.NONE) {
    violations.push({
      fieldName: "approvalRequirement.requiredApproverClass",
      message: "must name an approver class when approval is required",
    });
  }

  // Check step references
  const knownStepIds = new Set(steps.map((s) => s.stepId));
  const capabilityById = new Map(capabilities.map((c) => [c.connectorId, c]));
  const knownEvidenceIds = new Set(evidenceRequirements.map((e) => e.evidenceId));

  for (const step of steps) {
    const missingDeps = step.dependsOn.filter((d) => !knownStepIds.has(d));
    if (missingDeps.length > 0) {
      violations.push({
        fieldName: `steps[${step.stepId}].dependsOn`,
        message: `unknown dependency ids: ${missingDeps.join(", ")}`,
      });
    }

    const missingCaps = step.requiredCapabilities.filter((c) => !capabilityById.has(c));
    if (missingCaps.length > 0) {
      violations.push({
        fieldName: `steps[${step.stepId}].requiredCapabilities`,
        message: `unknown capability ids: ${missingCaps.join(", ")}`,
      });
    }

    for (const capId of step.requiredCapabilities) {
      const cap = capabilityById.get(capId);
      if (!cap) {continue;}
      const supportedKinds = getSupportedStepKinds(cap);
      if (!supportedKinds.includes(step.stepKind)) {
        violations.push({
          fieldName: `steps[${step.stepId}].requiredCapabilities`,
          message: `capability ${capId} does not allow step kind ${step.stepKind}; allowed kinds are ${supportedKinds.join(", ")}`,
        });
      }
    }

    const missingEvidence = step.expectedEvidence.filter((e) => !knownEvidenceIds.has(e));
    if (missingEvidence.length > 0) {
      violations.push({
        fieldName: `steps[${step.stepId}].expectedEvidence`,
        message: `unknown evidence ids: ${missingEvidence.join(", ")}`,
      });
    }

    if (missingEvidence.length === 0) {
      const stepEvidenceKinds = new Set(
        step.expectedEvidence.map((eid) => evidenceRequirements.find((e) => e.evidenceId === eid)!.evidenceKind)
      );
      for (const capId of step.requiredCapabilities) {
        const cap = capabilityById.get(capId);
        if (!cap) {continue;}
        const requiredKinds = new Set(getRequiredResultEvidenceKinds(cap));
        if (requiredKinds.size > 0 && ![...requiredKinds].every((k) => stepEvidenceKinds.has(k))) {
          violations.push({
            fieldName: `steps[${step.stepId}].expectedEvidence`,
            message: `capability ${capId} requires evidence kinds ${[...requiredKinds].join(", ")}`,
          });
        }
      }
    }
  }

  // Check for evidence ownership conflicts
  const evidenceOwners = new Map<string, string[]>();
  for (const step of steps) {
    for (const evidenceId of step.expectedEvidence) {
      const owners = evidenceOwners.get(evidenceId) ?? [];
      owners.push(step.stepId);
      evidenceOwners.set(evidenceId, owners);
    }
  }
  for (const [evidenceId, ownerStepIds] of evidenceOwners) {
    if (ownerStepIds.length > 1) {
      violations.push({
        fieldName: "steps.expectedEvidence",
        message: `evidenceId ${evidenceId} must belong to exactly one step; declared by ${ownerStepIds.join(", ")}`,
      });
    }
  }

  // Check capability compatibility
  for (const capability of capabilities) {
    if (capability.targetClass !== target.targetType) {
      violations.push({
        fieldName: `capabilities[${capability.connectorId}].targetClass`,
        message: `capability target class ${capability.targetClass} must match command target type ${target.targetType}`,
      });
    }
    if (riskLevelRank(riskProfile.riskLevel) < riskLevelRank(capability.minimumRiskLevel)) {
      violations.push({
        fieldName: `capabilities[${capability.connectorId}].minimumRiskLevel`,
        message: `command risk level ${riskProfile.riskLevel} is weaker than capability minimum ${capability.minimumRiskLevel}`,
      });
    }
    if (approvalModeRank(approvalRequirement.approvalMode) < approvalModeRank(capability.minimumApprovalMode)) {
      violations.push({
        fieldName: `capabilities[${capability.connectorId}].minimumApprovalMode`,
        message: `command approval mode ${approvalRequirement.approvalMode} is weaker than capability minimum ${capability.minimumApprovalMode}`,
      });
    }
    if (approverClassRank(approvalRequirement.requiredApproverClass) < approverClassRank(capability.minimumRequiredApproverClass)) {
      violations.push({
        fieldName: `capabilities[${capability.connectorId}].minimumRequiredApproverClass`,
        message: `command approver class ${approvalRequirement.requiredApproverClass} is weaker than capability minimum ${capability.minimumRequiredApproverClass}`,
      });
    }
  }

  // Check for dependency cycles
  if (containsDependencyCycle(steps)) {
    violations.push({ fieldName: "steps.dependsOn", message: "must not contain dependency cycles" });
  }

  raiseIfViolations("Command", violations);

  return Object.freeze({
    commandId, workspaceId, actorId, intent, target, context,
    steps: Object.freeze([...steps]),
    capabilities: Object.freeze([...capabilities]),
    riskProfile, approvalRequirement, rollbackPlan,
    evidenceRequirements: Object.freeze([...evidenceRequirements]),
    sourceProvenance, createdAt, updatedAt, currentState,
  });
}

export function commandWithAuthoritativeState(
  command: Command,
  currentState: CommandState,
  updatedAt: Date
): Command {
  return createCommand(
    command.commandId, command.workspaceId, command.actorId,
    command.intent, command.target, command.context,
    command.steps, command.capabilities,
    command.riskProfile, command.approvalRequirement,
    command.rollbackPlan, command.evidenceRequirements,
    command.sourceProvenance, command.createdAt, updatedAt,
    { currentState }
  );
}

export function requiresApproval(command: Command): boolean {
  return command.approvalRequirement.approvalMode !== ApprovalMode.NONE;
}

export function getCapabilityReference(command: Command, connectorId: string): CapabilityReference {
  const capability = command.capabilities.find((c) => c.connectorId === connectorId);
  if (!capability) {
    throw new TantherValidationError("Command", [{ fieldName: "capabilities", message: `unknown connectorId: ${connectorId}` }]);
  }
  return capability;
}

export function getEvidenceRequirement(command: Command, evidenceId: string): EvidenceRequirement {
  const req = command.evidenceRequirements.find((e) => e.evidenceId === evidenceId);
  if (!req) {
    throw new TantherValidationError("Command", [{ fieldName: "evidenceRequirements", message: `unknown evidenceId: ${evidenceId}` }]);
  }
  return req;
}

export function getEvidenceStepId(command: Command, evidenceId: string): string {
  const ownerStepIds = command.steps.filter((s) => s.expectedEvidence.includes(evidenceId)).map((s) => s.stepId);
  if (ownerStepIds.length === 1) {
    return ownerStepIds[0];
  }
  if (ownerStepIds.length > 1) {
    throw new TantherValidationError("Command", [{
      fieldName: "steps.expectedEvidence",
      message: `evidenceId ${evidenceId} is ambiguously owned by ${ownerStepIds.join(", ")}`,
    }]);
  }
  throw new TantherValidationError("Command", [{ fieldName: "evidenceRequirements", message: `no step owns evidenceId: ${evidenceId}` }]);
}

export function getCapabilityConnectorIds(command: Command): readonly string[] {
  return Object.freeze(command.capabilities.map((c) => c.connectorId));
}

export function getOrderedSteps(command: Command): readonly CommandStep[] {
  const pending = new Map(command.steps.map((s) => [s.stepId, s]));
  const ordered: CommandStep[] = [];
  const resolved = new Set<string>();

  while (pending.size > 0) {
    const readySteps = [...pending.values()].filter((s) => s.dependsOn.every((d) => resolved.has(d)));
    if (readySteps.length === 0) {
      throw new TantherValidationError("Command", [{ fieldName: "steps.dependsOn", message: "dependency cycle prevents execution ordering" }]);
    }
    readySteps.sort((a, b) => a.stepId.localeCompare(b.stepId));
    for (const step of readySteps) {
      ordered.push(step);
      resolved.add(step.stepId);
      pending.delete(step.stepId);
    }
  }
  return Object.freeze(ordered);
}

function containsDependencyCycle(steps: readonly CommandStep[]): boolean {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const dependencyMap = new Map(steps.map((s) => [s.stepId, new Set(s.dependsOn)]));

  function walk(stepId: string): boolean {
    if (visited.has(stepId)) {return false;}
    if (visiting.has(stepId)) {return true;}
    visiting.add(stepId);
    for (const dependencyId of dependencyMap.get(stepId) ?? []) {
      if (dependencyMap.has(dependencyId) && walk(dependencyId)) {
        return true;
      }
    }
    visiting.delete(stepId);
    visited.add(stepId);
    return false;
  }

  return steps.some((s) => walk(s.stepId));
}

// ============================================================================
// Snapshot and Hashing
// ============================================================================

export function buildCanonicalSnapshot(command: Command): Record<string, unknown> {
  return {
    commandId: command.commandId,
    workspaceId: command.workspaceId,
    actorId: command.actorId,
    intent: {
      intentType: command.intent.intentType,
      intentSummary: command.intent.intentSummary,
      expectedOutcome: command.intent.expectedOutcome,
      sensitivityLevel: command.intent.sensitivityLevel,
    },
    target: {
      targetType: command.target.targetType,
      targetRef: command.target.targetRef,
      scopeRef: command.target.scopeRef,
    },
    context: {
      requestId: command.context.requestId,
      sessionId: command.context.sessionId,
      traceId: command.context.traceId,
      originPort: command.context.originPort,
      originProtocol: command.context.originProtocol,
    },
    steps: getOrderedSteps(command).map((s) => ({
      stepId: s.stepId,
      stepKind: s.stepKind,
      stepDescription: s.stepDescription,
      dependsOn: [...s.dependsOn],
      requestedEffect: s.requestedEffect,
      requiredCapabilities: [...s.requiredCapabilities],
      expectedEvidence: [...s.expectedEvidence],
    })),
    capabilities: [...command.capabilities]
      .toSorted((a, b) => a.connectorId.localeCompare(b.connectorId))
      .map((c) => ({
        connectorId: c.connectorId,
        capabilityClass: c.capabilityClass,
        targetClass: c.targetClass,
        interactionMode: c.interactionMode,
        trustClass: c.trustClass,
        secretScope: c.secretScope,
        reversibilityHint: c.reversibilityHint,
        workflowCompatible: c.workflowCompatible,
        subagentCompatible: c.subagentCompatible,
        allowedStepKinds: [...getSupportedStepKinds(c)],
        resultEvidenceKinds: [...getRequiredResultEvidenceKinds(c)],
        minimumRiskLevel: c.minimumRiskLevel,
        minimumApprovalMode: c.minimumApprovalMode,
        minimumRequiredApproverClass: c.minimumRequiredApproverClass,
      })),
    riskProfile: {
      riskLevel: command.riskProfile.riskLevel,
      riskFactors: [...command.riskProfile.riskFactors],
      requiresHumanApproval: command.riskProfile.requiresHumanApproval,
      sideEffectClass: command.riskProfile.sideEffectClass,
    },
    approvalRequirement: {
      approvalMode: command.approvalRequirement.approvalMode,
      requiredApproverClass: command.approvalRequirement.requiredApproverClass,
      approvalScope: command.approvalRequirement.approvalScope,
      approvalReasonClass: command.approvalRequirement.approvalReasonClass,
    },
    rollbackPlan: {
      rollbackId: command.rollbackPlan.rollbackId,
      commandId: command.rollbackPlan.commandId,
      reversible: command.rollbackPlan.reversible,
      rollbackSteps: [...command.rollbackPlan.rollbackSteps],
      rollbackConstraints: [...command.rollbackPlan.rollbackConstraints],
      scrubRequirements: [...command.rollbackPlan.scrubRequirements],
    },
    evidenceRequirements: [...command.evidenceRequirements]
      .toSorted((a, b) => a.evidenceId.localeCompare(b.evidenceId))
      .map((e) => ({
        evidenceId: e.evidenceId,
        evidenceKind: e.evidenceKind,
        captureStage: e.captureStage,
        integrityRequired: e.integrityRequired,
      })),
    sourceProvenance: {
      sourceKind: command.sourceProvenance.sourceKind,
      sourceRef: command.sourceProvenance.sourceRef,
      submittedBy: command.sourceProvenance.submittedBy,
      submittedAt: command.sourceProvenance.submittedAt.toISOString(),
      authoredOriginHint: command.sourceProvenance.authoredOriginHint,
    },
    currentState: command.currentState,
    createdAt: command.createdAt.toISOString(),
    updatedAt: command.updatedAt.toISOString(),
  };
}

export function buildExecutionSnapshot(command: Command): Record<string, unknown> {
  const snapshot = { ...buildCanonicalSnapshot(command) };
  delete snapshot.currentState;
  delete snapshot.updatedAt;
  return snapshot;
}

export function computeCanonicalSnapshotHash(command: Command): string {
  const payload = JSON.stringify(buildCanonicalSnapshot(command), Object.keys(buildCanonicalSnapshot(command)).toSorted());
  return createHash("sha256").update(payload, "utf-8").digest("hex");
}

export function computeExecutionSnapshotHash(command: Command): string {
  const payload = JSON.stringify(buildExecutionSnapshot(command));
  return createHash("sha256").update(payload, "utf-8").digest("hex");
}

// ============================================================================
// Command ID Derivation
// ============================================================================

export interface DeriveCommandIdParams {
  workspaceId: string;
  actorId: string;
  context: CommandContext;
  intent: CommandIntent;
  target: CommandTarget;
  steps: readonly CommandStep[];
  capabilities: readonly CapabilityReference[];
  approvalRequirement: ApprovalRequirement;
  evidenceRequirements: readonly EvidenceRequirement[];
  rollbackReversible: boolean;
  rollbackSteps: readonly string[];
  rollbackConstraints: readonly string[];
  rollbackScrubRequirements: readonly string[];
}

export function deriveCommandId(params: DeriveCommandIdParams): string {
  const orderedStepIds = getOrderedStepIds(params.steps);
  const stepById = new Map(params.steps.map((s) => [s.stepId, s]));

  const identityPayload = {
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    intent: {
      intentType: params.intent.intentType,
      intentSummary: params.intent.intentSummary,
      expectedOutcome: params.intent.expectedOutcome,
      sensitivityLevel: params.intent.sensitivityLevel,
    },
    target: {
      targetType: params.target.targetType,
      targetRef: params.target.targetRef,
      scopeRef: params.target.scopeRef,
    },
    steps: orderedStepIds.map((id) => {
      const step = stepById.get(id)!;
      return {
        stepId: step.stepId,
        stepKind: step.stepKind,
        stepDescription: step.stepDescription,
        dependsOn: [...step.dependsOn].toSorted(),
        requestedEffect: step.requestedEffect,
        requiredCapabilities: [...step.requiredCapabilities].toSorted(),
        expectedEvidence: [...step.expectedEvidence].toSorted(),
      };
    }),
    capabilities: [...params.capabilities]
      .toSorted((a, b) => a.connectorId.localeCompare(b.connectorId))
      .map((c) => ({
        connectorId: c.connectorId,
        capabilityClass: c.capabilityClass,
        targetClass: c.targetClass,
        interactionMode: c.interactionMode,
        trustClass: c.trustClass,
        secretScope: c.secretScope,
        reversibilityHint: c.reversibilityHint,
        workflowCompatible: c.workflowCompatible,
        subagentCompatible: c.subagentCompatible,
        allowedStepKinds: [...getSupportedStepKinds(c)].map((k) => k),
        resultEvidenceKinds: [...getRequiredResultEvidenceKinds(c)].map((k) => k),
        minimumRiskLevel: c.minimumRiskLevel,
        minimumApprovalMode: c.minimumApprovalMode,
        minimumRequiredApproverClass: c.minimumRequiredApproverClass,
      })),
    approvalRequirement: {
      approvalMode: params.approvalRequirement.approvalMode,
      requiredApproverClass: params.approvalRequirement.requiredApproverClass,
      approvalScope: params.approvalRequirement.approvalScope,
      approvalReasonClass: params.approvalRequirement.approvalReasonClass,
    },
    evidenceRequirements: [...params.evidenceRequirements]
      .toSorted((a, b) => a.evidenceId.localeCompare(b.evidenceId))
      .map((e) => ({
        evidenceId: e.evidenceId,
        evidenceKind: e.evidenceKind,
        captureStage: e.captureStage,
        integrityRequired: e.integrityRequired,
      })),
    rollback: {
      reversible: params.rollbackReversible,
      rollbackSteps: [...params.rollbackSteps],
      rollbackConstraints: [...params.rollbackConstraints].toSorted(),
      scrubRequirements: [...params.rollbackScrubRequirements].toSorted(),
    },
  };

  const payload = JSON.stringify(identityPayload);
  const digest = createHash("sha256").update(payload, "utf-8").digest("hex").slice(0, 16);
  return `cmd_${digest}`;
}

function getOrderedStepIds(steps: readonly CommandStep[]): string[] {
  const pending = new Map(steps.map((s) => [s.stepId, s]));
  const ordered: string[] = [];
  const resolved = new Set<string>();

  while (pending.size > 0) {
    const readySteps = [...pending.values()].filter((s) => s.dependsOn.every((d) => resolved.has(d)));
    if (readySteps.length === 0) {
      throw new TantherValidationError("Command", [{ fieldName: "steps.dependsOn", message: "dependency cycle prevents execution ordering" }]);
    }
    readySteps.sort((a, b) => a.stepId.localeCompare(b.stepId));
    for (const step of readySteps) {
      ordered.push(step.stepId);
      resolved.add(step.stepId);
      pending.delete(step.stepId);
    }
  }
  return ordered;
}

// ============================================================================
// Command Builder
// ============================================================================

export interface BuildCommandParams {
  workspaceId: string;
  actorId: string;
  intent: CommandIntent;
  target: CommandTarget;
  context: CommandContext;
  steps: readonly CommandStep[];
  capabilities: readonly CapabilityReference[];
  riskProfile: RiskProfile;
  approvalRequirement: ApprovalRequirement;
  rollbackPlan: RollbackPlan;
  evidenceRequirements: readonly EvidenceRequirement[];
  sourceProvenance: SourceProvenance;
  createdAt?: Date;
}

export function buildCommand(params: BuildCommandParams): Command {
  const createdAt = params.createdAt ?? new Date();
  const commandId = deriveCommandId({
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    context: params.context,
    intent: params.intent,
    target: params.target,
    steps: params.steps,
    capabilities: params.capabilities,
    approvalRequirement: params.approvalRequirement,
    evidenceRequirements: params.evidenceRequirements,
    rollbackReversible: params.rollbackPlan.reversible,
    rollbackSteps: params.rollbackPlan.rollbackSteps,
    rollbackConstraints: params.rollbackPlan.rollbackConstraints,
    rollbackScrubRequirements: params.rollbackPlan.scrubRequirements,
  });

  return createCommand(
    commandId,
    params.workspaceId,
    params.actorId,
    params.intent,
    params.target,
    params.context,
    params.steps,
    params.capabilities,
    params.riskProfile,
    params.approvalRequirement,
    params.rollbackPlan,
    params.evidenceRequirements,
    params.sourceProvenance,
    createdAt,
    createdAt
  );
}
