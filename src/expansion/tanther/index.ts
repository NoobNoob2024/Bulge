/**
 * Tanther Expansion Layer
 * 
 * Layer 3: Bounded Extension Admission
 * 
 * This layer provides:
 * - Capability extension contracts
 * - Boundary validation for external extensions
 * - Plugin admission control
 * - Extension lifecycle management
 * 
 * Architecture:
 * - Can import: function, core
 * - Cannot be imported by: core, function
 * - Can be imported by: gnu-*
 */

// ============================================================================
// Capability Extension Contracts
// ============================================================================

export {
  // Capability registry
  CapabilityRegistry,
  createCapabilityRegistry,
  type CapabilityRegistration,
  type CapabilityExtension,
  
  // Extension contracts
  validateExtensionContract,
  type ExtensionContract,
  type ExtensionManifest,
  
  // Boundary checks
  checkExtensionBoundaries,
  type BoundaryCheckResult,
  type BoundaryViolation,
} from "./contracts/capability-registry.js";

// ============================================================================
// Extension Admission Control
// ============================================================================

export {
  // Admission controller
  ExtensionAdmissionController,
  createExtensionAdmissionController,
  type AdmissionRequest,
  type AdmissionDecision,
  type AdmissionPolicy,
  
  // Security sandbox
  SandboxPolicy,
  createSandboxPolicy,
  type SandboxConstraint,
  type SandboxViolation,
} from "./admission/admission-controller.js";

// ============================================================================
// Extension Lifecycle
// ============================================================================

export {
  // Lifecycle manager
  ExtensionLifecycleManager,
  createExtensionLifecycleManager,
  ExtensionState,
  type LifecycleTransition,
  type LifecycleEvent,
  
  // Health monitoring
  monitorExtensionHealth,
  type HealthStatus,
  type HealthCheck,
} from "./lifecycle/extension-lifecycle.js";

// ============================================================================
// Version
// ============================================================================

export const TANTHER_EXPANSION_VERSION = "1.0.0";
