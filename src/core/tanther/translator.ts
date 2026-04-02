/**
 * Tanther Function - Translator
 * 
 * Translated from Python: tanther/function/translator.py
 * 
 * Translator converts external protocol payloads into canonical command objects.
 * Translator should not define trust semantics - it only maps.
 */

import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";
import {
  SourceKind,
  type Command,
  type CommandIntent,
  type CommandTarget,
  type CapabilityReference,
  type RiskProfile,
  type ApprovalRequirement,
  type RollbackPlan,
  type EvidenceRequirement,
  buildCommand,
} from "./common-space.js";

// ============================================================================
// Enums
// ============================================================================

export enum ProtocolName {
  REST = "REST",
  CLI = "CLI",
  MCP = "MCP",
  A2A = "A2A",
  N8N = "N8N",
}

export enum ResponseMode {
  SYNCHRONOUS = "synchronous",
  ASYNCHRONOUS = "asynchronous",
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

function enumViolation<T extends string>(fieldName: string, value: T, enumValues: readonly T[]): FieldViolation[] {
  if (!enumValues.includes(value)) {
    return [{ fieldName, message: `must be one of ${enumValues.join(", ")}` }];
  }
  return [];
}

function enumSequenceViolation<T extends string>(fieldName: string, values: readonly T[], enumValues: readonly T[]): FieldViolation[] {
  const violations: FieldViolation[] = [];
  if (values.length === 0) {
    return [{ fieldName, message: "must not be empty" }];
  }
  for (let i = 0; i < values.length; i++) {
    violations.push(...enumViolation(`${fieldName}[${i}]`, values[i], enumValues));
  }
  const uniqueValues = new Set(values);
  if (uniqueValues.size !== values.length) {
    violations.push({ fieldName, message: "must contain unique values" });
  }
  return violations;
}

function normalizeDatetime(fieldName: string, value: Date): Date {
  if (!(value instanceof Date) || isNaN(value.getTime())) {
    throw new TantherValidationError("Translator", [{ fieldName, message: "must be a valid Date" }]);
  }
  return value;
}

// ============================================================================
// Port Context
// ============================================================================

export interface PortContext {
  readonly portId: string;
  readonly portName: string;
  readonly protocolName: ProtocolName;
  readonly sourceKind: SourceKind;
  readonly sourceRef: string;
  readonly responseMode: ResponseMode;
  readonly authenticatedActorId: string | null;
  readonly authenticatedWorkspaceId: string | null;
}

export function createPortContext(
  portId: string,
  portName: string,
  protocolName: ProtocolName,
  sourceKind: SourceKind,
  sourceRef: string,
  responseMode: ResponseMode,
  authenticatedActorId?: string | null,
  authenticatedWorkspaceId?: string | null
): PortContext {
  const violations = [
    ...textViolation("portId", portId),
    ...textViolation("portName", portName),
    ...enumViolation("protocolName", protocolName, Object.values(ProtocolName)),
    ...enumViolation("sourceKind", sourceKind, Object.values(SourceKind)),
    ...textViolation("sourceRef", sourceRef),
    ...enumViolation("responseMode", responseMode, Object.values(ResponseMode)),
    ...optionalTextViolation("authenticatedActorId", authenticatedActorId ?? null),
    ...optionalTextViolation("authenticatedWorkspaceId", authenticatedWorkspaceId ?? null),
  ];
  raiseIfViolations("PortContext", violations);
  return Object.freeze({
    portId, portName, protocolName, sourceKind, sourceRef, responseMode,
    authenticatedActorId: authenticatedActorId ?? null,
    authenticatedWorkspaceId: authenticatedWorkspaceId ?? null,
  });
}

// ============================================================================
// Protocol Request
// ============================================================================

export interface ProtocolRequest {
  readonly protocolRequestId: string;
  readonly protocolSessionId: string | null;
  readonly protocolTraceId: string | null;
  readonly actorId: string | null;
  readonly workspaceId: string | null;
  readonly submittedBy: string;
  readonly intent: CommandIntent;
  readonly target: CommandTarget;
  readonly steps: readonly unknown[];
  readonly capabilities: readonly CapabilityReference[];
  readonly riskProfile: RiskProfile;
  readonly approvalRequirement: ApprovalRequirement;
  readonly rollbackPlan: RollbackPlan;
  readonly evidenceRequirements: readonly EvidenceRequirement[];
}

export function createProtocolRequest(
  protocolRequestId: string,
  submittedBy: string,
  intent: CommandIntent,
  target: CommandTarget,
  steps: readonly unknown[],
  capabilities: readonly CapabilityReference[],
  riskProfile: RiskProfile,
  approvalRequirement: ApprovalRequirement,
  rollbackPlan: RollbackPlan,
  evidenceRequirements: readonly EvidenceRequirement[],
  options?: {
    protocolSessionId?: string | null;
    protocolTraceId?: string | null;
    actorId?: string | null;
    workspaceId?: string | null;
  }
): ProtocolRequest {
  const violations: FieldViolation[] = [
    ...textViolation("protocolRequestId", protocolRequestId),
    ...optionalTextViolation("protocolSessionId", options?.protocolSessionId ?? null),
    ...optionalTextViolation("protocolTraceId", options?.protocolTraceId ?? null),
    ...optionalTextViolation("actorId", options?.actorId ?? null),
    ...optionalTextViolation("workspaceId", options?.workspaceId ?? null),
    ...textViolation("submittedBy", submittedBy),
  ];

  if (!steps || steps.length === 0) {
    violations.push({ fieldName: "steps", message: "must not be empty" });
  }

  if (capabilities.length === 0) {
    violations.push({ fieldName: "capabilities", message: "must not be empty" });
  }

  if (evidenceRequirements.length === 0) {
    violations.push({ fieldName: "evidenceRequirements", message: "must not be empty" });
  }

  raiseIfViolations("ProtocolRequest", violations);

  return Object.freeze({
    protocolRequestId,
    protocolSessionId: options?.protocolSessionId ?? null,
    protocolTraceId: options?.protocolTraceId ?? null,
    actorId: options?.actorId ?? null,
    workspaceId: options?.workspaceId ?? null,
    submittedBy,
    intent,
    target,
    steps: Object.freeze([...steps]),
    capabilities: Object.freeze([...capabilities]),
    riskProfile,
    approvalRequirement,
    rollbackPlan,
    evidenceRequirements: Object.freeze([...evidenceRequirements]),
  });
}

// ============================================================================
// Translation Result
// ============================================================================

export interface TranslationResult {
  readonly translatedCommand: Command;
  readonly fieldBindings: ReadonlyMap<string, string>;
  readonly sourceProvenance: {
    readonly sourceKind: SourceKind;
    readonly sourceRef: string;
    readonly submittedBy: string;
    readonly submittedAt: Date;
  };
}

export function createTranslationResult(
  translatedCommand: Command,
  fieldBindings: ReadonlyMap<string, string>,
  sourceProvenance: {
    sourceKind: SourceKind;
    sourceRef: string;
    submittedBy: string;
    submittedAt: Date;
  }
): TranslationResult {
  return Object.freeze({
    translatedCommand,
    fieldBindings,
    sourceProvenance: Object.freeze({ ...sourceProvenance }),
  });
}

// ============================================================================
// Translator Class
// ============================================================================

export class Translator {
  readonly translatorId: string;
  readonly supportedProtocols: readonly ProtocolName[];

  constructor(params: {
    translatorId: string;
    supportedProtocols: readonly ProtocolName[];
  }) {
    const violations = [
      ...textViolation("translatorId", params.translatorId),
      ...enumSequenceViolation("supportedProtocols", params.supportedProtocols, Object.values(ProtocolName)),
    ];
    raiseIfViolations("Translator", violations);

    this.translatorId = params.translatorId;
    this.supportedProtocols = Object.freeze([...params.supportedProtocols]);
  }

  translate(params: {
    incomingPayload: ProtocolRequest;
    portContext: PortContext;
    translatedAt?: Date;
  }): TranslationResult {
    const { incomingPayload, portContext, translatedAt = new Date() } = params;

    if (!this.supportedProtocols.includes(portContext.protocolName)) {
      throw new TantherValidationError("Translator", [{
        fieldName: "protocolName",
        message: `unsupported protocol: ${portContext.protocolName}`,
      }]);
    }

    const actorId = resolveIdentityField({
      fieldName: "actorId",
      payloadValue: incomingPayload.actorId,
      authenticatedValue: portContext.authenticatedActorId,
    });

    const workspaceId = resolveIdentityField({
      fieldName: "workspaceId",
      payloadValue: incomingPayload.workspaceId,
      authenticatedValue: portContext.authenticatedWorkspaceId,
    });

    const normalizedTime = normalizeDatetime("translatedAt", translatedAt);

    // These mappings stay explicit so protocol identities never leak in undocumented ways
    const commandContext = Object.freeze({
      requestId: incomingPayload.protocolRequestId,
      sessionId: incomingPayload.protocolSessionId,
      traceId: incomingPayload.protocolTraceId,
      originPort: portContext.portName,
      originProtocol: portContext.protocolName,
    });

    const sourceProvenance = Object.freeze({
      sourceKind: portContext.sourceKind,
      sourceRef: portContext.sourceRef,
      submittedBy: incomingPayload.submittedBy,
      submittedAt: normalizedTime,
      authoredOriginHint: null,
    });

    const translatedCommand = buildCommand({
      workspaceId,
      actorId,
      intent: incomingPayload.intent,
      target: incomingPayload.target,
      context: commandContext,
      steps: incomingPayload.steps as Parameters<typeof buildCommand>[0]["steps"],
      capabilities: incomingPayload.capabilities,
      riskProfile: incomingPayload.riskProfile,
      approvalRequirement: incomingPayload.approvalRequirement,
      rollbackPlan: incomingPayload.rollbackPlan,
      evidenceRequirements: incomingPayload.evidenceRequirements,
      sourceProvenance,
      createdAt: normalizedTime,
    });

    const fieldBindings = new Map<string, string>([
      ["protocolRequestId", "CommandContext.requestId"],
      ["protocolSessionId", "CommandContext.sessionId"],
      ["protocolTraceId", "CommandContext.traceId"],
      ["portName", "CommandContext.originPort"],
      ["protocolName", "CommandContext.originProtocol"],
      ["actorId", "Command.actorId"],
      ["workspaceId", "Command.workspaceId"],
      ["sourceKind", "SourceProvenance.sourceKind"],
      ["sourceRef", "SourceProvenance.sourceRef"],
    ]);

    return createTranslationResult(translatedCommand, fieldBindings, sourceProvenance);
  }
}

// Factory function
export function createTranslator(params: {
  translatorId: string;
  supportedProtocols: readonly ProtocolName[];
}): Translator {
  return new Translator(params);
}

// ============================================================================
// Helper Functions
// ============================================================================

function resolveIdentityField(params: {
  fieldName: string;
  payloadValue: string | null;
  authenticatedValue: string | null;
}): string {
  const { fieldName, payloadValue, authenticatedValue } = params;

  if (payloadValue === null && authenticatedValue === null) {
    throw new TantherValidationError("Translator", [{
      fieldName,
      message: "missing explicit identity mapping",
    }]);
  }

  if (payloadValue !== null && authenticatedValue !== null && payloadValue !== authenticatedValue) {
    throw new TantherValidationError("Translator", [{
      fieldName,
      message: "payload identity conflicts with authenticated port identity",
    }]);
  }

  return payloadValue ?? authenticatedValue ?? "";
}
