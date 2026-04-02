/**
 * Tanther Function - Port
 * 
 * Translated from Python: tanther/function/port.py
 * 
 * Port accepts protocol-native requests and returns authoritative outcomes only.
 */

import { TantherValidationError, type FieldViolation, raiseIfViolations } from "./errors.js";
import { CommandState, SourceKind } from "./common-space.js";
import {
  ProtocolName,
  ResponseMode,
  type PortContext,
  type ProtocolRequest,
  type TranslationResult,
  type Translator,
  createPortContext,
} from "./translator.js";

// ============================================================================
// Enums
// ============================================================================

export enum EntryDirection {
  INGRESS = "ingress",
  EGRESS = "egress",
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

function boolViolation(fieldName: string, value: boolean): FieldViolation[] {
  if (typeof value !== "boolean") {
    return [{ fieldName, message: "must be a boolean" }];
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

// ============================================================================
// Port Contract
// ============================================================================

export interface PortContract {
  readonly portId: string;
  readonly protocolName: ProtocolName;
  readonly entryDirection: EntryDirection;
  readonly responseMode: ResponseMode;
  readonly translatorBinding: string;
  readonly authenticationRequired: boolean;
  readonly responseMappingContract: readonly string[];
}

export function createPortContract(
  portId: string,
  protocolName: ProtocolName,
  entryDirection: EntryDirection,
  responseMode: ResponseMode,
  translatorBinding: string,
  authenticationRequired: boolean,
  responseMappingContract: readonly string[]
): PortContract {
  const violations = [
    ...textViolation("portId", portId),
    ...enumViolation("protocolName", protocolName, Object.values(ProtocolName)),
    ...enumViolation("entryDirection", entryDirection, Object.values(EntryDirection)),
    ...enumViolation("responseMode", responseMode, Object.values(ResponseMode)),
    ...textViolation("translatorBinding", translatorBinding),
    ...boolViolation("authenticationRequired", authenticationRequired),
    ...textSequenceViolation("responseMappingContract", responseMappingContract),
  ];
  raiseIfViolations("PortContract", violations);

  return Object.freeze({
    portId,
    protocolName,
    entryDirection,
    responseMode,
    translatorBinding,
    authenticationRequired,
    responseMappingContract: Object.freeze([...responseMappingContract]),
  });
}

// ============================================================================
// Port Request
// ============================================================================

export interface PortRequest {
  readonly requestPayload: ProtocolRequest;
  readonly callerId: string | null;
  readonly workspaceId: string | null;
}

export function createPortRequest(
  requestPayload: ProtocolRequest,
  callerId?: string | null,
  workspaceId?: string | null
): PortRequest {
  const violations: FieldViolation[] = [
    ...optionalTextViolation("callerId", callerId ?? null),
    ...optionalTextViolation("workspaceId", workspaceId ?? null),
  ];

  if (!requestPayload || typeof requestPayload !== "object") {
    violations.push({ fieldName: "requestPayload", message: "must be a ProtocolRequest" });
  }

  raiseIfViolations("PortRequest", violations);

  return Object.freeze({
    requestPayload,
    callerId: callerId ?? null,
    workspaceId: workspaceId ?? null,
  });
}

// ============================================================================
// Authoritative Outcome
// ============================================================================

export interface AuthoritativeOutcome {
  readonly commandId: string;
  readonly currentState: CommandState;
  readonly success: boolean;
  readonly receiptId: string | null;
  readonly evidenceIds: readonly string[];
  readonly failureMessages: readonly string[];
}

export function createAuthoritativeOutcome(
  commandId: string,
  currentState: CommandState,
  success: boolean,
  receiptId: string | null,
  evidenceIds: readonly string[],
  failureMessages: readonly string[]
): AuthoritativeOutcome {
  const violations = [
    ...textViolation("commandId", commandId),
    ...enumViolation("currentState", currentState, Object.values(CommandState)),
    ...boolViolation("success", success),
    ...optionalTextViolation("receiptId", receiptId),
    ...textSequenceViolation("evidenceIds", evidenceIds, true),
    ...textSequenceViolation("failureMessages", failureMessages, true),
  ];
  raiseIfViolations("AuthoritativeOutcome", violations);

  return Object.freeze({
    commandId,
    currentState,
    success,
    receiptId,
    evidenceIds: Object.freeze([...evidenceIds]),
    failureMessages: Object.freeze([...failureMessages]),
  });
}

// ============================================================================
// Port Response
// ============================================================================

export interface PortResponse {
  readonly protocolName: ProtocolName;
  readonly responsePayload: Record<string, unknown>;
}

export function createPortResponse(
  protocolName: ProtocolName,
  responsePayload: Record<string, unknown>
): PortResponse {
  const violations = [
    ...enumViolation("protocolName", protocolName, Object.values(ProtocolName)),
  ];

  if (!responsePayload || typeof responsePayload !== "object" || Array.isArray(responsePayload)) {
    violations.push({ fieldName: "responsePayload", message: "must be a mapping" });
  }

  raiseIfViolations("PortResponse", violations);

  return Object.freeze({
    protocolName,
    responsePayload: Object.freeze({ ...responsePayload }),
  });
}

// ============================================================================
// Port Class
// ============================================================================

export class Port {
  readonly contract: PortContract;
  readonly translator: Translator;

  constructor(params: {
    contract: PortContract;
    translator: Translator;
  }) {
    const { contract, translator } = params;

    if (contract.translatorBinding !== translator.translatorId) {
      throw new TantherValidationError("Port", [{
        fieldName: "translatorBinding",
        message: "port contract must name the bound translator id",
      }]);
    }

    this.contract = contract;
    this.translator = translator;
  }

  ingest(portRequest: PortRequest): TranslationResult {
    if (this.contract.authenticationRequired && !portRequest.callerId) {
      throw new TantherValidationError("Port", [{
        fieldName: "callerId",
        message: "authenticated callerId is required for this port",
      }]);
    }

    const portContext = createPortContext(
      this.contract.portId,
      this.contract.portId,
      this.contract.protocolName,
      SourceKind.PORT,
      `${this.contract.protocolName.toLowerCase()}://${this.contract.portId}`,
      this.contract.responseMode,
      portRequest.callerId,
      portRequest.workspaceId
    );

    return this.translator.translate({
      incomingPayload: portRequest.requestPayload,
      portContext,
    });
  }

  renderAuthoritativeResponse(outcome: AuthoritativeOutcome): PortResponse {
    if (this.contract.responseMode === ResponseMode.SYNCHRONOUS && !outcome.success && outcome.failureMessages.length === 0) {
      throw new TantherValidationError("Port", [{
        fieldName: "failureMessages",
        message: "failed authoritative outcomes must carry failure messages",
      }]);
    }

    const responsePayload: Record<string, unknown> = {
      commandId: outcome.commandId,
      currentState: outcome.currentState,
      success: outcome.success,
      receiptId: outcome.receiptId,
      evidenceIds: [...outcome.evidenceIds],
      failureMessages: [...outcome.failureMessages],
    };

    const missingMappingFields = this.contract.responseMappingContract.filter(
      (fieldName) => !(fieldName in responsePayload)
    );

    if (missingMappingFields.length > 0) {
      throw new TantherValidationError("Port", [{
        fieldName: "responseMappingContract",
        message: `authoritative response omitted mapped fields: ${missingMappingFields.join(", ")}`,
      }]);
    }

    return createPortResponse(this.contract.protocolName, responsePayload);
  }
}

// Factory function
export function createPort(params: {
  contract: PortContract;
  translator: Translator;
}): Port {
  return new Port(params);
}
