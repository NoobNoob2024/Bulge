/**
 * Tanther Core - Autoscript authored command form
 * 
 * Translated from Python: tanther/core/autoscript.py
 * 
 * Autoscript is the official authoring form of Common Space.
 * It maps directly into canonical command structures.
 */

import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";
import {
  ApprovalMode,
  ApprovalReasonClass,
  ApprovalRequirement,
  CapabilityClass,
  CapabilityReference,
  Command,
  CommandContext,
  CommandIntent,
  CommandStep,
  CommandTarget,
  EvidenceCaptureStage,
  EvidenceKind,
  EvidenceRequirement,
  IntentType,
  InteractionMode,
  RequiredApproverClass,
  ReversibilityHint,
  RiskLevel,
  RiskProfile,
  RollbackPlan,
  SensitivityLevel,
  SideEffectClass,
  SourceKind,
  SourceProvenance,
  StepKind,
  TargetType,
  TrustClass,
  buildCommand,
  deriveCommandId,
} from "./common-space.js";

// ============================================================================
// Constants
// ============================================================================

export const SUPPORTED_AUTOSCRIPT_SCHEMA_VERSIONS = new Set(["v1"]);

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
// Autoscript Block Types
// ============================================================================

export interface AutoscriptHeader {
  readonly workspaceId: string;
  readonly actorId: string;
  readonly originHint: string | null;
}

export function createAutoscriptHeader(
  workspaceId: string,
  actorId: string,
  originHint?: string | null
): AutoscriptHeader {
  const violations: FieldViolation[] = [
    ...textViolation("workspaceId", workspaceId),
    ...textViolation("actorId", actorId),
  ];
  if (originHint !== undefined && originHint !== null) {
    violations.push(...textViolation("originHint", originHint));
  }
  raiseIfViolations("AutoscriptHeader", violations);
  return Object.freeze({ workspaceId, actorId, originHint: originHint ?? null });
}

export interface AutoscriptIntentBlock {
  readonly intentType: IntentType;
  readonly summary: string;
  readonly expectedOutcome: string;
  readonly sensitivityLevel: SensitivityLevel;
}

export function createAutoscriptIntentBlock(
  intentType: IntentType,
  summary: string,
  expectedOutcome: string,
  sensitivityLevel: SensitivityLevel
): AutoscriptIntentBlock {
  const violations = [
    ...enumViolation("intentType", intentType, Object.values(IntentType)),
    ...textViolation("summary", summary),
    ...textViolation("expectedOutcome", expectedOutcome),
    ...enumViolation("sensitivityLevel", sensitivityLevel, Object.values(SensitivityLevel)),
  ];
  raiseIfViolations("AutoscriptIntentBlock", violations);
  return Object.freeze({ intentType, summary, expectedOutcome, sensitivityLevel });
}

export interface AutoscriptTargetBlock {
  readonly targetType: TargetType;
  readonly targetRef: string;
  readonly scopeRef: string;
}

export function createAutoscriptTargetBlock(
  targetType: TargetType,
  targetRef: string,
  scopeRef: string
): AutoscriptTargetBlock {
  const violations = [
    ...enumViolation("targetType", targetType, Object.values(TargetType)),
    ...textViolation("targetRef", targetRef),
    ...textViolation("scopeRef", scopeRef),
  ];
  raiseIfViolations("AutoscriptTargetBlock", violations);
  return Object.freeze({ targetType, targetRef, scopeRef });
}

export interface AutoscriptStepBlock {
  readonly stepId: string;
  readonly kind: StepKind;
  readonly description: string;
  readonly dependsOn: readonly string[];
  readonly requestedEffect: string;
  readonly requiredCapabilities: readonly string[];
}

export function createAutoscriptStepBlock(
  stepId: string,
  kind: StepKind,
  description: string,
  dependsOn: readonly string[],
  requestedEffect: string,
  requiredCapabilities: readonly string[]
): AutoscriptStepBlock {
  const violations: FieldViolation[] = [
    ...textViolation("stepId", stepId),
    ...enumViolation("kind", kind, Object.values(StepKind)),
    ...textViolation("description", description),
    ...textViolation("requestedEffect", requestedEffect),
    ...uniqueTextSequence("dependsOn", dependsOn, true),
    ...uniqueTextSequence("requiredCapabilities", requiredCapabilities, false),
  ];
  if (dependsOn.includes(stepId)) {
    violations.push({ fieldName: "dependsOn", message: "may not depend on itself" });
  }
  raiseIfViolations("AutoscriptStepBlock", violations);
  return Object.freeze({
    stepId, kind, description,
    dependsOn: Object.freeze([...dependsOn]),
    requestedEffect,
    requiredCapabilities: Object.freeze([...requiredCapabilities]),
  });
}

export interface AutoscriptApprovalBlock {
  readonly approvalMode: ApprovalMode;
  readonly requestedScope: string;
  readonly reasonClass: ApprovalReasonClass;
}

export function createAutoscriptApprovalBlock(
  approvalMode: ApprovalMode,
  requestedScope: string,
  reasonClass: ApprovalReasonClass
): AutoscriptApprovalBlock {
  const violations = [
    ...enumViolation("approvalMode", approvalMode, Object.values(ApprovalMode)),
    ...textViolation("requestedScope", requestedScope),
    ...enumViolation("reasonClass", reasonClass, Object.values(ApprovalReasonClass)),
  ];
  raiseIfViolations("AutoscriptApprovalBlock", violations);
  return Object.freeze({ approvalMode, requestedScope, reasonClass });
}

export type StepCaptureStage = readonly [string, EvidenceCaptureStage];

export interface AutoscriptEvidenceBlock {
  readonly requiredEvidence: readonly EvidenceKind[];
  readonly captureStage: EvidenceCaptureStage;
  readonly stepCaptureStages: readonly StepCaptureStage[];
}

export function createAutoscriptEvidenceBlock(
  requiredEvidence: readonly EvidenceKind[],
  captureStage: EvidenceCaptureStage,
  stepCaptureStages?: readonly StepCaptureStage[]
): AutoscriptEvidenceBlock {
  const normalizedStepCaptureStages = stepCaptureStages ?? [];
  const violations: FieldViolation[] = [
    ...enumViolation("captureStage", captureStage, Object.values(EvidenceCaptureStage)),
  ];

  if (requiredEvidence.length === 0) {
    violations.push({ fieldName: "requiredEvidence", message: "must not be empty" });
  } else {
    for (let i = 0; i < requiredEvidence.length; i++) {
      violations.push(...enumViolation(`requiredEvidence[${i}]`, requiredEvidence[i], Object.values(EvidenceKind)));
    }
  }

  const uniqueEvidence = new Set(requiredEvidence);
  if (uniqueEvidence.size !== requiredEvidence.length) {
    violations.push({ fieldName: "requiredEvidence", message: "must contain unique evidence kinds" });
  }

  const seenStepIds = new Set<string>();
  for (let i = 0; i < normalizedStepCaptureStages.length; i++) {
    const stage = normalizedStepCaptureStages[i];
    if (!Array.isArray(stage) || stage.length !== 2) {
      violations.push({ fieldName: `stepCaptureStages[${i}]`, message: "must be a [stepId, captureStage] tuple" });
      continue;
    }
    const [stepId, stageValue] = stage;
    const stepViolations = textViolation(`stepCaptureStages[${i}].stepId`, stepId);
    violations.push(...stepViolations);
    violations.push(...enumViolation(`stepCaptureStages[${i}].captureStage`, stageValue, Object.values(EvidenceCaptureStage)));
    if (stepViolations.length === 0 && seenStepIds.has(stepId)) {
      violations.push({ fieldName: "stepCaptureStages.stepId", message: "must be unique" });
    }
    seenStepIds.add(stepId);
  }

  raiseIfViolations("AutoscriptEvidenceBlock", violations);
  return Object.freeze({
    requiredEvidence: Object.freeze([...requiredEvidence]),
    captureStage,
    stepCaptureStages: Object.freeze([...normalizedStepCaptureStages]),
  });
}

export interface AutoscriptRollbackBlock {
  readonly reversible: boolean;
  readonly rollbackSteps: readonly string[];
  readonly scrubRequirements: readonly string[];
}

export function createAutoscriptRollbackBlock(
  reversible: boolean,
  rollbackSteps: readonly string[],
  scrubRequirements: readonly string[]
): AutoscriptRollbackBlock {
  const violations: FieldViolation[] = [
    ...boolViolation("reversible", reversible),
    ...uniqueTextSequence("rollbackSteps", rollbackSteps, true),
    ...uniqueTextSequence("scrubRequirements", scrubRequirements, true),
  ];

  if (reversible && rollbackSteps.length === 0) {
    violations.push({ fieldName: "rollbackSteps", message: "must declare rollback steps when reversible is true" });
  }
  if (!reversible && rollbackSteps.length > 0) {
    violations.push({ fieldName: "rollbackSteps", message: "must be empty when reversible is false" });
  }

  raiseIfViolations("AutoscriptRollbackBlock", violations);
  return Object.freeze({
    reversible,
    rollbackSteps: Object.freeze([...rollbackSteps]),
    scrubRequirements: Object.freeze([...scrubRequirements]),
  });
}

// ============================================================================
// Autoscript Document
// ============================================================================

export interface AutoscriptDocument {
  readonly scriptId: string;
  readonly schemaVersion: string;
  readonly header: AutoscriptHeader;
  readonly intent: AutoscriptIntentBlock;
  readonly target: AutoscriptTargetBlock;
  readonly steps: readonly AutoscriptStepBlock[];
  readonly approval: AutoscriptApprovalBlock;
  readonly evidence: AutoscriptEvidenceBlock;
  readonly rollback: AutoscriptRollbackBlock;
}

export function createAutoscriptDocument(
  scriptId: string,
  schemaVersion: string,
  header: AutoscriptHeader,
  intent: AutoscriptIntentBlock,
  target: AutoscriptTargetBlock,
  steps: readonly AutoscriptStepBlock[],
  approval: AutoscriptApprovalBlock,
  evidence: AutoscriptEvidenceBlock,
  rollback: AutoscriptRollbackBlock
): AutoscriptDocument {
  const violations: FieldViolation[] = [
    ...textViolation("scriptId", scriptId),
    ...textViolation("schemaVersion", schemaVersion),
  ];

  if (!SUPPORTED_AUTOSCRIPT_SCHEMA_VERSIONS.has(schemaVersion)) {
    violations.push({ fieldName: "schemaVersion", message: `unsupported autoscript schema version: ${schemaVersion}` });
  }

  const stepIds = steps.map((s) => s.stepId);
  if (stepIds.length === 0) {
    violations.push({ fieldName: "steps", message: "must not be empty" });
  }
  if (new Set(stepIds).size !== stepIds.length) {
    violations.push({ fieldName: "steps.stepId", message: "must be unique" });
  }

  const knownStepIds = new Set(stepIds);
  for (const step of steps) {
    const missingDependencies = step.dependsOn.filter((d) => !knownStepIds.has(d));
    if (missingDependencies.length > 0) {
      violations.push({
        fieldName: `steps[${step.stepId}].dependsOn`,
        message: `unknown dependency ids: ${missingDependencies.join(", ")}`,
      });
    }
  }

  const unknownStageSteps = evidence.stepCaptureStages
    .map(([stepId]) => stepId)
    .filter((stepId) => !knownStepIds.has(stepId));
  if (unknownStageSteps.length > 0) {
    violations.push({
      fieldName: "evidence.stepCaptureStages",
      message: `unknown step ids: ${unknownStageSteps.join(", ")}`,
    });
  }

  raiseIfViolations("AutoscriptDocument", violations);
  return Object.freeze({
    scriptId, schemaVersion, header, intent, target,
    steps: Object.freeze([...steps]),
    approval, evidence, rollback,
  });
}

// ============================================================================
// Conversion to Command
// ============================================================================

export interface ToCommandParams {
  document: AutoscriptDocument;
  requestId: string;
  sourceKind: SourceKind;
  sourceRef: string;
  submittedBy: string;
  submittedAt: Date;
  originPort: string;
  originProtocol: string;
  traceId?: string | null;
  connectorCapabilities: ReadonlyMap<string, CapabilityReference>;
}

export function autoscriptToCommand(params: ToCommandParams): Command {
  const { document, requestId, sourceKind, sourceRef, submittedBy, submittedAt, originPort, originProtocol, traceId = null, connectorCapabilities } = params;

  const violations: FieldViolation[] = [
    ...textViolation("requestId", requestId),
    ...textViolation("sourceRef", sourceRef),
    ...textViolation("submittedBy", submittedBy),
    ...textViolation("originPort", originPort),
    ...textViolation("originProtocol", originProtocol),
  ];
  if (traceId !== null) {
    violations.push(...textViolation("traceId", traceId));
  }
  if (!(submittedAt instanceof Date) || isNaN(submittedAt.getTime())) {
    violations.push({ fieldName: "submittedAt", message: "must be a valid Date" });
  }

  const missingCapabilities: string[] = [];
  for (const step of document.steps) {
    for (const capabilityId of step.requiredCapabilities) {
      if (!connectorCapabilities.has(capabilityId)) {
        missingCapabilities.push(capabilityId);
      }
    }
  }
  if (missingCapabilities.length > 0) {
    violations.push({
      fieldName: "connectorCapabilities",
      message: `missing capability contracts for: ${[...new Set(missingCapabilities)].toSorted().join(", ")}`,
    });
  }

  raiseIfViolations("AutoscriptDocument", violations);

  const commandContext = Object.freeze({
    requestId,
    sessionId: document.scriptId,
    traceId,
    originPort,
    originProtocol,
  });

  const commandIntent = Object.freeze({
    intentType: document.intent.intentType,
    intentSummary: document.intent.summary,
    expectedOutcome: document.intent.expectedOutcome,
    sensitivityLevel: document.intent.sensitivityLevel,
  });

  const commandTarget = Object.freeze({
    targetType: document.target.targetType,
    targetRef: document.target.targetRef,
    scopeRef: document.target.scopeRef,
  });

  // Build step-level evidence requirements
  const { evidenceRequirements, stepEvidenceMap } = buildStepEvidenceRequirements({
    scriptId: document.scriptId,
    steps: document.steps,
    requiredEvidence: document.evidence.requiredEvidence,
    defaultCaptureStage: document.evidence.captureStage,
    stepCaptureStages: document.evidence.stepCaptureStages,
  });

  const canonicalSteps: CommandStep[] = document.steps.map((step) =>
    Object.freeze({
      stepId: step.stepId,
      stepKind: step.kind,
      stepDescription: step.description,
      dependsOn: step.dependsOn,
      requestedEffect: step.requestedEffect,
      requiredCapabilities: step.requiredCapabilities,
      expectedEvidence: stepEvidenceMap.get(step.stepId) ?? [],
    })
  );

  const requiredCapabilityIds = new Set<string>();
  for (const step of document.steps) {
    for (const capId of step.requiredCapabilities) {
      requiredCapabilityIds.add(capId);
    }
  }

  const commandCapabilities: CapabilityReference[] = [...requiredCapabilityIds]
    .toSorted()
    .map((id) => connectorCapabilities.get(id)!);

  const rollbackConstraints = inferRollbackConstraints(document.rollback, document.steps);
  const riskProfile = inferRiskProfile(
    document.intent.sensitivityLevel,
    document.steps,
    document.rollback,
    document.approval.approvalMode
  );

  if (riskProfile.requiresHumanApproval && document.approval.approvalMode === ApprovalMode.NONE) {
    throw new TantherValidationError("AutoscriptDocument", [{
      fieldName: "approval.approvalMode",
      message: "high-risk authored commands must declare an approval mode explicitly",
    }]);
  }

  const approvalRequirement = inferApprovalRequirement({
    approvalMode: document.approval.approvalMode,
    requestedScope: document.approval.requestedScope,
    reasonClass: document.approval.reasonClass,
    riskProfile,
  });

  const commandId = deriveCommandId({
    workspaceId: document.header.workspaceId,
    actorId: document.header.actorId,
    context: commandContext,
    intent: commandIntent,
    target: commandTarget,
    steps: canonicalSteps,
    capabilities: commandCapabilities,
    approvalRequirement,
    evidenceRequirements,
    rollbackReversible: document.rollback.reversible,
    rollbackSteps: document.rollback.rollbackSteps,
    rollbackConstraints,
    rollbackScrubRequirements: document.rollback.scrubRequirements,
  });

  const rollbackPlan: RollbackPlan = Object.freeze({
    rollbackId: `rollback-${document.scriptId}`,
    commandId,
    reversible: document.rollback.reversible,
    rollbackSteps: document.rollback.rollbackSteps,
    rollbackConstraints,
    scrubRequirements: document.rollback.scrubRequirements,
  });

  return buildCommand({
    workspaceId: document.header.workspaceId,
    actorId: document.header.actorId,
    intent: commandIntent,
    target: commandTarget,
    context: commandContext,
    steps: canonicalSteps,
    capabilities: commandCapabilities,
    riskProfile,
    approvalRequirement,
    rollbackPlan,
    evidenceRequirements,
    sourceProvenance: Object.freeze({
      sourceKind,
      sourceRef,
      submittedBy,
      submittedAt,
      authoredOriginHint: document.header.originHint,
    }),
    createdAt: submittedAt,
  });
}

// ============================================================================
// Helper Functions
// ============================================================================

interface BuildStepEvidenceRequirementsResult {
  evidenceRequirements: EvidenceRequirement[];
  stepEvidenceMap: Map<string, string[]>;
}

function buildStepEvidenceRequirements(params: {
  scriptId: string;
  steps: readonly AutoscriptStepBlock[];
  requiredEvidence: readonly EvidenceKind[];
  defaultCaptureStage: EvidenceCaptureStage;
  stepCaptureStages: readonly StepCaptureStage[];
}): BuildStepEvidenceRequirementsResult {
  const { scriptId, steps, requiredEvidence, defaultCaptureStage, stepCaptureStages } = params;

  const evidenceRequirements: EvidenceRequirement[] = [];
  const stepEvidenceMap = new Map<string, string[]>();

  const captureStageByStep = new Map<string, EvidenceCaptureStage>(stepCaptureStages as [string, EvidenceCaptureStage][]);

  for (const step of steps) {
    const currentStepEvidenceIds: string[] = [];
    const captureStage = captureStageByStep.get(step.stepId) ?? defaultCaptureStage;

    for (let index = 0; index < requiredEvidence.length; index++) {
      const evidenceKind = requiredEvidence[index];
      const evidenceId = `${scriptId}-${step.stepId}-evidence-${index + 1}`;
      evidenceRequirements.push(Object.freeze({
        evidenceId,
        evidenceKind,
        captureStage,
        integrityRequired: true,
      }));
      currentStepEvidenceIds.push(evidenceId);
    }
    stepEvidenceMap.set(step.stepId, currentStepEvidenceIds);
  }

  return { evidenceRequirements, stepEvidenceMap };
}

function inferRiskProfile(
  sensitivityLevel: SensitivityLevel,
  steps: readonly AutoscriptStepBlock[],
  rollback: AutoscriptRollbackBlock,
  approvalMode: ApprovalMode
): RiskProfile {
  let sideEffectClass = SideEffectClass.NONE;
  const riskFactors: string[] = [`sensitivity:${sensitivityLevel}`];
  let requiresHumanApproval = approvalMode === ApprovalMode.HUMAN;

  const hasSideEffectSteps = steps.some((s) => s.kind === StepKind.WRITE || s.kind === StepKind.EXECUTE || s.kind === StepKind.ROLLBACK);
  const hasReadSteps = steps.some((s) => s.kind === StepKind.READ);

  if (hasSideEffectSteps) {
    riskFactors.push("side_effecting_command");
    sideEffectClass = rollback.reversible ? SideEffectClass.REVERSIBLE_WRITE : SideEffectClass.IRREVERSIBLE_WRITE;
    if (sensitivityLevel === SensitivityLevel.HIGH || sensitivityLevel === SensitivityLevel.CRITICAL) {
      requiresHumanApproval = true;
    }
  } else if (hasReadSteps) {
    sideEffectClass = SideEffectClass.OBSERVATIONAL;
  }

  const riskLevelMap: Record<SensitivityLevel, RiskLevel> = {
    [SensitivityLevel.LOW]: RiskLevel.LOW,
    [SensitivityLevel.MODERATE]: RiskLevel.MODERATE,
    [SensitivityLevel.HIGH]: RiskLevel.HIGH,
    [SensitivityLevel.CRITICAL]: RiskLevel.CRITICAL,
  };

  return Object.freeze({
    riskLevel: riskLevelMap[sensitivityLevel],
    riskFactors: Object.freeze(riskFactors),
    requiresHumanApproval,
    sideEffectClass,
  });
}

interface InferApprovalRequirementParams {
  approvalMode: ApprovalMode;
  requestedScope: string;
  reasonClass: ApprovalReasonClass;
  riskProfile: RiskProfile;
}

function inferApprovalRequirement(params: InferApprovalRequirementParams): ApprovalRequirement {
  const { approvalMode, requestedScope, reasonClass, riskProfile } = params;

  const effectiveApprovalMode = riskProfile.requiresHumanApproval ? ApprovalMode.HUMAN : approvalMode;

  const approverClassMap: Record<ApprovalMode, RequiredApproverClass> = {
    [ApprovalMode.NONE]: RequiredApproverClass.NONE,
    [ApprovalMode.HUMAN]: RequiredApproverClass.ADMINISTRATOR,
    [ApprovalMode.SERVICE]: RequiredApproverClass.GOVERNANCE_SERVICE,
  };

  return Object.freeze({
    approvalMode: effectiveApprovalMode,
    requiredApproverClass: approverClassMap[effectiveApprovalMode],
    approvalScope: requestedScope,
    approvalReasonClass: reasonClass,
  });
}

function inferRollbackConstraints(
  rollback: AutoscriptRollbackBlock,
  steps: readonly AutoscriptStepBlock[]
): readonly string[] {
  if (!rollback.reversible) {
    return Object.freeze(["command declares irreversible effects"]);
  }

  const sideEffectSteps = steps
    .filter((s) => s.kind === StepKind.WRITE || s.kind === StepKind.EXECUTE || s.kind === StepKind.ROLLBACK)
    .map((s) => s.stepId);

  if (sideEffectSteps.length === 0) {
    return Object.freeze(["rollback requested without side-effecting steps"]);
  }

  return Object.freeze(sideEffectSteps.map((stepId) => `rollback must cover ${stepId}`));
}

// ============================================================================
// Convenience Factory
// ============================================================================

export function makeCapabilityReference(
  connectorId: string,
  capabilityClass: CapabilityClass,
  targetClass: TargetType,
  interactionMode: InteractionMode,
  trustClass: TrustClass,
  secretScope: string,
  reversibilityHint: ReversibilityHint
): CapabilityReference {
  return Object.freeze({
    connectorId,
    capabilityClass,
    targetClass,
    interactionMode,
    trustClass,
    secretScope,
    reversibilityHint,
    workflowCompatible: false,
    subagentCompatible: false,
    allowedStepKinds: [],
    resultEvidenceKinds: [],
    minimumRiskLevel: RiskLevel.LOW,
    minimumApprovalMode: ApprovalMode.NONE,
    minimumRequiredApproverClass: RequiredApproverClass.NONE,
  });
}
