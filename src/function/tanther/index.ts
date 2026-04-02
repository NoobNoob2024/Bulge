/**
 * Tanther Function Layer
 * 
 * Layer 2: Protocol translation, connectors, ports
 * 
 * This layer provides:
 * - Surface adapters for OpenClaw integration
 * - Protocol translation between OpenClaw and Tanther Core
 * - Connector implementations for execution
 * 
 * Dependencies:
 * - Downward: core/tanther (strict)
 * - No upward dependencies to expansion or gnu-*
 */

// ============================================================================
// Surface Adapters (OpenClaw Integration)
// ============================================================================

export {
  evaluatePolicy,
  resolveExecApprovalDecision,
  formatSystemRunAllowlistMissMessage,
  type SystemRunPolicyDecision,
} from "./adapters/policy-evaluation.js";

// ============================================================================
// Surface Orchestration (Approval Workflows)
// ============================================================================

export {
  initializeApprovalAuthority,
  resolveApprovalDecision,
  validateApprovalForRuntime,
  consumeApprovalForExecution,
  resolveTransportGrant,
  buildExecApprovalRequest,
  validateApprovalRequestContext,
  type ApprovalAuthorityFailure,
  type ApprovalAuthoritySuccess,
  type ApprovalOrchestrationResult,
  type ApprovalRequestContext,
  type RuntimeContext,
  type ApprovalTransportGrant,
} from "./surfaces/approval-orchestration.js";

// ============================================================================
// Approval Manager (Migrated from gateway/)
// ============================================================================

export {
  ExecApprovalManager,
  type ExecApprovalRecord,
  type ExecApprovalIdLookupResult,
} from "./surfaces/approval-manager.js";

// ============================================================================
// System Run Binding (Migrated from infra/)
// ============================================================================

export {
  normalizeSystemRunApprovalPlan,
  buildSystemRunApprovalEnvBinding,
  buildSystemRunApprovalBinding,
} from "./surfaces/system-run-binding.js";

export type {
  SystemRunApprovalBinding,
  SystemRunApprovalFileOperand,
  SystemRunApprovalPlan,
  ExecApprovalRequestPayload,
} from "../../core/tanther/tanther-openclaw-contracts.js";

// ============================================================================
// System Run Context (Migrated from infra/)
// ============================================================================

export {
  parsePreparedSystemRunPayload,
  resolveSystemRunApprovalRequestContext,
  resolveSystemRunApprovalRuntimeContext,
} from "./surfaces/system-run-context.js";

// ============================================================================
// System Run Command (Migrated from infra/)
// ============================================================================

export {
  formatExecCommand,
  extractShellCommandFromArgv,
  validateSystemRunCommandConsistency,
  resolveSystemRunCommand,
  resolveSystemRunCommandRequest,
  type SystemRunCommandValidation,
  type ResolvedSystemRunCommand,
} from "./surfaces/system-run-command.js";

// ============================================================================
// System Run Normalize (Migrated from infra/)
// ============================================================================

export {
  normalizeNonEmptyString,
  normalizeStringArray,
} from "./surfaces/system-run-normalize.js";

// ============================================================================
// Shell Environment (Migrated from infra/)
// ============================================================================

export {
  getShellEnvAppliedKeys,
  getShellPathFromLoginShell,
  loadShellEnvFallback,
  resetShellPathCacheForTests,
  resolveShellEnvFallbackTimeoutMs,
  shouldDeferShellEnvFallback,
  shouldEnableShellEnvFallback,
  type ShellEnvFallbackOptions,
  type ShellEnvFallbackResult,
} from "./surfaces/shell-env.js";

// ============================================================================
// OpenClaw Integration (Migrated from gateway/)
// ============================================================================

export {
  // Types
  type GatewayApprovalClientContext,
  type PreparedExecApprovalRequest,
  type ExecApprovalSnapshotLookup,
  // Functions
  prepareExecApprovalRequest,
  initializeExecApprovalAuthority,
  resolveExecApprovalAuthorityDecision,
  resolveSystemRunApprovalTransport,
} from "./surfaces/openclaw-integration.js";

// ============================================================================
// Re-exports from Core (for convenience)
// ============================================================================

export {
  // Service lifecycle
  initTantherService,
  getTantherService,
  resetTantherService,
  type TantherService,
  type TantherServiceOptions,
  
  // Exec authority
  initExecApprovalAuthority,
  prepareExecRunAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  recordExecPostExecution,
  consumeExecApprovalAuthority,
  
  // Types
  type ExecAuthorityService,
  type ExecAuthorityRecord,
  type ExecAuthorityStage,
  type ExecAuthorityMatchResult,
  type ExecPostExecutionRecord,
  type ExecPolicyDecision,
  type ExecApprovalRequest,
  
  // Execution Policy Types (for exec-approvals)
  type ExecHost,
  type ExecSecurity,
  type ExecAsk,
  normalizeExecHost,
  normalizeExecSecurity,
  normalizeExecAsk,
} from "../../core/tanther/index.js";

// ============================================================================
// Exec Policy Helpers
// ============================================================================

export {
  minSecurity,
  maxAsk,
} from "./surfaces/exec-policy-helpers.js";

// ============================================================================
// Exec Approvals Storage (Migrated from infra/)
// ============================================================================

export {
  DEFAULT_EXEC_APPROVAL_TIMEOUT_MS,
  type ExecAllowlistEntry,
  type SkillBinTrustEntry,
  type ExecApprovalsDefaults,
  type ExecApprovalsAgent,
  type ExecApprovalsFile,
  type ExecApprovalsSnapshot,
  type ExecApprovalsResolved,
  resolveExecApprovalsPath,
  resolveExecApprovalsSocketPath,
  normalizeExecApprovals,
  mergeExecApprovalsSocketDefaults,
  readExecApprovalsSnapshot,
  loadExecApprovals,
  saveExecApprovals,
  ensureExecApprovals,
  recordAllowlistUse,
  addAllowlistEntry,
} from "./surfaces/exec-approvals-storage.js";

// ============================================================================
// Exec Approval Settings (Migrated from infra/)
// ============================================================================

export {
  type ExecApprovalsDefaultOverrides,
  resolveExecApprovals,
  resolveExecApprovalsFromFile,
  requiresExecApproval,
} from "./surfaces/exec-approval-settings.js";

// ============================================================================
// Exec Command Resolution (Migrated from infra/)
// ============================================================================

export {
  DEFAULT_SAFE_BINS,
  resolveCommandResolution,
  resolveCommandResolutionFromArgv,
  type CommandResolution,
} from "./surfaces/exec-command-resolution.js";

// ============================================================================
// Exec Wrapper Resolution (Migrated from infra/)
// ============================================================================

export {
  MAX_DISPATCH_WRAPPER_DEPTH,
  POSIX_SHELL_WRAPPERS,
  WINDOWS_CMD_WRAPPERS,
  POWERSHELL_WRAPPERS,
  DISPATCH_WRAPPER_EXECUTABLES,
  basenameLower,
  normalizeExecutableToken,
  isDispatchWrapperExecutable,
  isShellWrapperExecutable,
  unwrapKnownShellMultiplexerInvocation,
  isEnvAssignment,
  unwrapEnvInvocation,
  unwrapKnownDispatchWrapperInvocation,
  unwrapDispatchWrappersForResolution,
  resolveDispatchWrapperExecutionPlan,
  hasEnvManipulationBeforeShellWrapper,
  extractShellWrapperInlineCommand,
  extractShellWrapperCommand,
  type ShellWrapperCommand,
  type ShellMultiplexerUnwrapResult,
  type DispatchWrapperUnwrapResult,
  type DispatchWrapperExecutionPlan,
} from "./surfaces/exec-wrapper-resolution.js";

// ============================================================================
// Exec Allowlist Pattern (Migrated from infra/)
// ============================================================================

export { matchesExecAllowlistPattern } from "./surfaces/exec-allowlist-pattern.js";

// ============================================================================
// Shell Inline Command (Migrated from infra/)
// ============================================================================

export {
  POSIX_INLINE_COMMAND_FLAGS,
  POWERSHELL_INLINE_COMMAND_FLAGS,
  resolveInlineCommandMatch,
} from "./surfaces/shell-inline-command.js";

// ============================================================================
// Exec Approvals Analysis (Migrated from infra/)
// ============================================================================

export {
  isWindowsPlatform,
  splitCommandChainWithOperators,
  splitCommandChain,
  analyzeShellCommand,
  analyzeArgvCommand,
  buildSafeShellCommand,
  resolvePlannedSegmentArgv,
  buildSafeBinsShellCommand,
  buildEnforcedShellCommand,
  type ExecCommandSegment,
  type ExecCommandAnalysis,
  type ShellChainOperator,
  type ShellChainPart,
} from "./surfaces/exec-approvals-analysis.js";

// ============================================================================
// Exec Approvals Allowlist (Migrated from infra/)
// ============================================================================

export {
  normalizeSafeBins,
  resolveSafeBins,
  isSafeBinUsage,
  evaluateExecAllowlist,
  evaluateShellAllowlist,
  resolveAllowAlwaysPatterns,
  type ExecAllowlistContext,
  type ExecAllowlistEvaluation,
  type ExecAllowlistAnalysis,
  type ExecSegmentSatisfiedBy,
} from "./surfaces/exec-approvals-allowlist.js";

// ============================================================================
// Safe Bin Policy (Migrated from infra/)
// ============================================================================

export {
  SAFE_BIN_PROFILE_FIXTURES,
  SAFE_BIN_PROFILES,
  buildLongFlagPrefixMap,
  collectKnownLongFlags,
  normalizeSafeBinProfileFixtures,
  renderSafeBinDeniedFlagsDocBullets,
  resolveSafeBinDeniedFlags,
  resolveSafeBinProfiles,
  validateSafeBinArgv,
  type SafeBinProfile,
  type SafeBinProfileFixture,
  type SafeBinProfileFixtures,
} from "./surfaces/safe-bin-policy.js";

// ============================================================================
// Safe Bin Trust (Migrated from infra/)
// ============================================================================

export {
  buildTrustedSafeBinDirs,
  getTrustedSafeBinDirs,
  isTrustedSafeBinPath,
  listWritableExplicitTrustedSafeBinDirs,
  normalizeTrustedSafeBinDirs,
  type WritableTrustedSafeBinDir,
} from "./surfaces/safe-bin-trust.js";

// ============================================================================
// Safe Bin Runtime Policy (Migrated from infra/)
// ============================================================================

export {
  isInterpreterLikeSafeBin,
  listInterpreterLikeSafeBins,
  resolveExecSafeBinRuntimePolicy,
  resolveMergedSafeBinProfileFixtures,
  type ExecSafeBinConfigScope,
} from "./surfaces/safe-bin-runtime-policy.js";

// ============================================================================
// Exec Safety (Migrated from infra/)
// ============================================================================

export { isSafeExecutableValue } from "./surfaces/exec-safety.js";

// ============================================================================
// Exec Denied Surface (Migrated from infra/)
// ============================================================================

export {
  buildExecDeniedError,
  type ExecDeniedSurfaceStatus,
} from "./surfaces/exec-denied-surface.js";

// ============================================================================
// Exec Approval Command Display (Migrated from infra/)
// ============================================================================

export {
  sanitizeExecApprovalDisplayText,
  resolveExecApprovalCommandDisplay,
} from "./surfaces/exec-approval-command-display.js";

// ============================================================================
// Version
// ============================================================================

export const TANTHER_FUNCTION_VERSION = "1.0.0";

// ============================================================================
// Exec Approval Surface (Migrated from infra/)
// ============================================================================

export {
  hasConfiguredExecApprovalDmRoute,
  resolveExecApprovalInitiatingSurfaceState,
  type ExecApprovalInitiatingSurfaceState,
} from "./surfaces/exec-approval-surface.js";

// ============================================================================
// Exec Approval Session Target (Migrated from infra/)
// ============================================================================

export {
  resolveExecApprovalSessionTarget,
  type ExecApprovalForwardTarget,
  type ExecApprovalSessionTarget,
} from "./surfaces/exec-approval-session-target.js";

// ============================================================================
// Exec Approval Reply (Migrated from infra/)
// ============================================================================

export {
  buildExecApprovalFollowupPayload,
  buildExecApprovalPendingReplyPayload,
  buildExecApprovalUnavailableReplyPayload,
  getExecApprovalApproverDmNoticeText,
  getExecApprovalReplyMetadata,
  type ExecApprovalPendingReplyParams,
  type ExecApprovalReplyMetadata,
  type ExecApprovalUnavailableReason,
  type ExecApprovalUnavailableReplyParams,
} from "./surfaces/exec-approval-reply.js";

// ============================================================================
// Exec Host (Migrated from infra/)
// ============================================================================

export {
  requestExecHostViaSocket,
  type ExecHostError,
  type ExecHostRequest,
  type ExecHostResponse,
  type ExecHostRunResult,
} from "./surfaces/exec-host.js";

// ============================================================================
// Exec Approval Forwarder (Migrated from infra/)
// ============================================================================

export {
  createExecApprovalForwarder,
  type ExecApprovalForwarder,
  type ExecApprovalForwarderDeps,
} from "./surfaces/exec-approval-forwarder.js";
