/**
 * Tanther Core & Function - TypeScript Implementation
 * 
 * Complete port of tanther/core and tanther/function from Python to TypeScript
 * Integrated directly into OpenClaw
 * 
 * Architecture Layers:
 * - Core: Owns truth (Common Space, State Controller, Guard Engine)
 * - Function: Protocol translation, connectors, ports
 * - Expansion: Bounded extension admission
 * - GNU(auto): Reusable automation
 * - GNU(interact): Human-facing interaction
 */

// ============================================================================
// Errors
// ============================================================================

export {
  TantherValidationError,
  raiseIfViolations,
  type FieldViolation,
} from "./errors.js";

// ============================================================================
// Common Space - Core canonical types
// ============================================================================

export {
  // Enums
  CommandState,
  IntentType,
  SensitivityLevel,
  TargetType,
  StepKind,
  CapabilityClass,
  InteractionMode,
  TrustClass,
  ReversibilityHint,
  RiskLevel,
  SideEffectClass,
  ApprovalMode,
  RequiredApproverClass,
  ApprovalReasonClass,
  ApproverType,
  ApprovalDecision,
  EvidenceKind,
  EvidenceCaptureStage,
  SourceKind,
  // Execution Policy Types (from infra/exec-approvals)
  type ExecHost,
  type ExecSecurity,
  type ExecAsk,
  normalizeExecHost,
  normalizeExecSecurity,
  normalizeExecAsk,
  // Types
  type CommandIntent,
  type CommandTarget,
  type CommandContext,
  type CommandStep,
  type CapabilityReference,
  type CapabilityReferenceOptions,
  type RiskProfile,
  type ApprovalRequirement,
  type ApprovalRecord,
  type RollbackPlan,
  type EvidenceRequirement,
  type SourceProvenance,
  type Command,
  type CommandOptions,
  // Factory functions
  createCommandIntent,
  createCommandTarget,
  createCommandContext,
  createCommandStep,
  createCapabilityReference,
  createRiskProfile,
  createApprovalRequirement,
  createApprovalRecord,
  createRollbackPlan,
  createEvidenceRequirement,
  createSourceProvenance,
  createCommand,
  commandWithAuthoritativeState,
  requiresApproval,
  getCapabilityReference,
  getEvidenceRequirement,
  getEvidenceStepId,
  getCapabilityConnectorIds,
  getOrderedSteps,
  getSupportedStepKinds,
  getRequiredResultEvidenceKinds,
  buildCanonicalSnapshot,
  buildExecutionSnapshot,
  computeCanonicalSnapshotHash,
  computeExecutionSnapshotHash,
  deriveCommandId,
  buildCommand,
  type DeriveCommandIdParams,
  type BuildCommandParams,
} from "./common-space.js";

// ============================================================================
// Guard Contracts
// ============================================================================

export {
  PRE_EXECUTION_STAGE_SEQUENCE,
  POST_EXECUTION_STAGE_SEQUENCE,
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

// ============================================================================
// Guard Engine
// ============================================================================

export {
  GuardEngine,
  createGuardEngine,
} from "./guard-engine.js";

// ============================================================================
// Receipt, Evidence, Rollback
// ============================================================================

export {
  // Enums
  ExecutionStatus,
  RollbackExecutionStatus,
  EvidenceCompletenessStatus,
  // Types
  type ExecutionReceipt,
  type EvidenceRecord,
  type RollbackRecord,
  // Factory functions
  createExecutionReceipt,
  createEvidenceRecord,
  createRollbackRecord,
  normalizeExecutionReceipt,
  captureEvidenceRecords,
  normalizeRollbackRecord,
  verifyEvidenceIntegrity,
  type EvidenceItem,
  type NormalizeExecutionReceiptParams,
  type CaptureEvidenceRecordsParams,
  type NormalizeRollbackRecordParams,
} from "./receipt-evidence-rollback.js";

// ============================================================================
// State Controller
// ============================================================================

export {
  // Enums
  RollbackStatus,
  IdempotencyClaimStatus,
  // Types
  type CommandStateRecord,
  type StateTransition,
  type RegistrationRecord,
  type FailureRecord,
  type ApprovalBinding,
  type ReceiptBinding,
  type EvidenceBinding,
  type RollbackBinding,
  type RollbackEvent,
  type IdempotencyClaim,
  // Class
  StateController,
  createStateController,
} from "./state-controller.js";

// ============================================================================
// Autoscript - Authoring form of Common Space
// ============================================================================

export {
  SUPPORTED_AUTOSCRIPT_SCHEMA_VERSIONS,
  // Types
  type AutoscriptHeader,
  type AutoscriptIntentBlock,
  type AutoscriptTargetBlock,
  type AutoscriptStepBlock,
  type AutoscriptApprovalBlock,
  type StepCaptureStage,
  type AutoscriptEvidenceBlock,
  type AutoscriptRollbackBlock,
  type AutoscriptDocument,
  type ToCommandParams,
  // Factory functions
  createAutoscriptHeader,
  createAutoscriptIntentBlock,
  createAutoscriptTargetBlock,
  createAutoscriptStepBlock,
  createAutoscriptApprovalBlock,
  createAutoscriptEvidenceBlock,
  createAutoscriptRollbackBlock,
  createAutoscriptDocument,
  autoscriptToCommand,
  makeCapabilityReference,
} from "./autoscript.js";

// ============================================================================
// Function / Translator
// ============================================================================

export {
  ProtocolName,
  ResponseMode,
  type PortContext,
  type ProtocolRequest,
  type TranslationResult,
  type Translator,
  createPortContext,
  createProtocolRequest,
  createTranslationResult,
  createTranslator,
} from "./translator.js";

// ============================================================================
// Function / Connector
// ============================================================================

export {
  type ConnectorContract,
  type ConnectorEvidenceMaterial,
  type ConnectorExecutionRequest,
  type ConnectorExecutionResult,
  type ConnectorExecutor,
  type Connector,
  createConnectorContract,
  createConnectorEvidenceMaterial,
  createConnectorExecutionRequest,
  createConnectorExecutionResult,
  createConnector,
} from "./connector.js";

// ============================================================================
// Function / Port
// ============================================================================

export {
  EntryDirection,
  type PortContract,
  type PortRequest,
  type AuthoritativeOutcome,
  type PortResponse,
  type Port,
  createPortContract,
  createPortRequest,
  createAuthoritativeOutcome,
  createPortResponse,
  createPort,
} from "./port.js";

// ============================================================================
// Exec Authority - Native TypeScript Implementation
// ============================================================================

export {
  ExecAuthorityService,
  getExecAuthorityService,
  resetExecAuthorityService,
  initExecApprovalAuthority,
  prepareExecRunAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  recordExecPostExecution,
  consumeExecApprovalAuthority,
  evaluateExecPolicy,
  type ExecAuthorityStage,
  type ExecAuthorityRecord,
  type ExecAuthorityMatchResult,
  type ExecPostExecutionRecord,
  type ExecPolicyDecision,
  type ExecApprovalRequest,
} from "./exec-authority.js";

// ExecApprovalDecision is defined in infra/exec-approvals.ts

// ============================================================================
// Service - Initialization and lifecycle management
// ============================================================================

export {
  initTantherService,
  getTantherService,
  isTantherServiceInitialized,
  resetTantherService,
  type TantherService,
  type TantherServiceOptions,
} from "./service.js";

// ============================================================================
// System Utilities
// ============================================================================

export {
  resolveEffectiveHomeDir,
  resolveRequiredHomeDir,
  expandHomePrefix,
  resolveHomeRelativePath,
} from "./home-dir.js";

export {
  isExecutableFile,
  resolveExecutableFromPathEnv,
  resolveExecutablePath,
} from "./executable-path.js";

export {
  HOST_DANGEROUS_ENV_KEY_VALUES,
  HOST_DANGEROUS_ENV_KEYS,
  HOST_DANGEROUS_ENV_PREFIXES,
  HOST_DANGEROUS_OVERRIDE_ENV_KEY_VALUES,
  HOST_DANGEROUS_OVERRIDE_ENV_KEYS,
  HOST_DANGEROUS_OVERRIDE_ENV_PREFIXES,
  HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEY_VALUES,
  HOST_SHELL_WRAPPER_ALLOWED_OVERRIDE_ENV_KEYS,
  isDangerousHostEnvOverrideVarName,
  isDangerousHostEnvVarName,
  normalizeEnvVarKey,
  sanitizeHostExecEnv,
  sanitizeSystemRunEnvOverrides,
} from "./host-env-security.js";

export { requestJsonlSocket } from "./jsonl-socket.js";

// ============================================================================
// Legacy adapters (for backward compatibility during migration)
// ============================================================================

export type {
  TantherExecApprovalStage,
  TantherExecApprovalAuthorityRecord,
  TantherExecApprovalMatchResult,
  TantherExecPostExecutionRecord,
  TantherExecApprovalConsumeResult,
} from "./tanther-exec-authority.js";

export {
  createTantherExecApprovalAuthority,
  resolveExecApprovalAuthority as resolveTantherExecApprovalAuthority,
  matchExecApprovalAuthority as matchTantherExecApprovalAuthority,
  recordExecPostExecution as recordTantherExecPostExecution,
  consumeExecApprovalAuthority as consumeTantherExecApprovalAuthority,
  createTantherSystemRunAuthority,
} from "./tanther-exec-authority.js";

export type {
  TantherSystemRunPolicyDecision,
} from "./tanther-exec-policy.js";

export {
  evaluateTantherSystemRunPolicy,
} from "./tanther-exec-policy.js";

export type {
  TantherApprovalDecision,
  TantherAuthorityFailure,
  TantherApprovalResolution,
  TantherPostExecResult,
  TantherApprovalTransportGrant,
} from "./tanther-openclaw-contracts.js";

// ============================================================================
// Security Utilities
// ============================================================================

export {
  detectCommandObfuscation,
  type ObfuscationDetection,
} from "./exec-obfuscation-detect.js";
