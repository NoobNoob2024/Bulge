/**
 * Capability Registry
 * 
 * Manages capability extensions and validates extension contracts.
 * Part of Layer 3: Expansion (Bounded Extension Admission)
 */

import {
  type CapabilityReference,
  type CapabilityClass,
  type TargetType,
  CapabilityClass as CC,
  TargetType as TT,
} from "../../../core/tanther/common-space.js";

// ============================================================================
// Types
// ============================================================================

export interface CapabilityExtension {
  readonly extensionId: string;
  readonly extensionVersion: string;
  readonly provides: CapabilityReference[];
  readonly requires: CapabilityReference[];
  readonly sandboxConstraints: SandboxConstraint[];
}

export interface CapabilityRegistration {
  readonly capability: CapabilityReference;
  readonly providedBy: string;
  readonly registeredAt: Date;
  readonly expiresAt: Date | null;
}

export interface ExtensionContract {
  readonly contractVersion: string;
  readonly extensions: CapabilityExtension[];
  readonly metadata: {
    readonly author: string;
    readonly license: string;
    readonly repository?: string;
  };
}

export interface ExtensionManifest {
  readonly manifestVersion: string;
  readonly extensionId: string;
  readonly version: string;
  readonly capabilities: {
    readonly provides: string[];
    readonly requires: string[];
  };
  readonly permissions: string[];
  readonly resources: {
    readonly memory?: string;
    readonly timeout?: number;
  };
}

export interface BoundaryViolation {
  readonly type: "unauthorized_capability" | "resource_exceeded" | "sandbox_escape";
  readonly extensionId: string;
  readonly message: string;
  readonly details: Record<string, unknown>;
}

export interface BoundaryCheckResult {
  readonly allowed: boolean;
  readonly violations: BoundaryViolation[];
}

interface SandboxConstraint {
  readonly type: string;
  readonly limit: number | string;
}

// ============================================================================
// Capability Registry
// ============================================================================

export class CapabilityRegistry {
  private registrations: Map<string, CapabilityRegistration> = new Map();
  private extensions: Map<string, CapabilityExtension> = new Map();

  /**
   * Register a capability extension.
   * 
   * Validates the extension contract and registers all provided capabilities.
   */
  registerExtension(extension: CapabilityExtension): { ok: true } | { ok: false; errors: string[] } {
    const errors: string[] = [];

    // Validate extension ID
    if (!extension.extensionId || extension.extensionId.length === 0) {
      errors.push("extensionId is required");
    }

    // Check for duplicate extension
    if (this.extensions.has(extension.extensionId)) {
      errors.push(`extension ${extension.extensionId} is already registered`);
    }

    // Validate capabilities
    for (const cap of extension.provides) {
      const validation = this.validateCapabilityReference(cap);
      if (!validation.valid) {
        errors.push(`invalid capability ${cap.connectorId}: ${validation.error}`);
      }
    }

    if (errors.length > 0) {
      return { ok: false, errors };
    }

    // Register extension
    this.extensions.set(extension.extensionId, extension);

    // Register provided capabilities
    for (const cap of extension.provides) {
      const registration: CapabilityRegistration = {
        capability: cap,
        providedBy: extension.extensionId,
        registeredAt: new Date(),
        expiresAt: null,
      };
      this.registrations.set(cap.connectorId, registration);
    }

    return { ok: true };
  }

  /**
   * Unregister an extension and all its capabilities.
   */
  unregisterExtension(extensionId: string): boolean {
    const extension = this.extensions.get(extensionId);
    if (!extension) {
      return false;
    }

    // Remove capability registrations
    for (const cap of extension.provides) {
      this.registrations.delete(cap.connectorId);
    }

    // Remove extension
    this.extensions.delete(extensionId);
    return true;
  }

  /**
   * Get a capability registration by ID.
   */
  getCapability(capabilityId: string): CapabilityRegistration | null {
    return this.registrations.get(capabilityId) ?? null;
  }

  /**
   * Get all capabilities provided by an extension.
   */
  getExtensionCapabilities(extensionId: string): CapabilityReference[] {
    const extension = this.extensions.get(extensionId);
    return extension?.provides ?? [];
  }

  /**
   * Check if an extension is registered.
   */
  hasExtension(extensionId: string): boolean {
    return this.extensions.has(extensionId);
  }

  /**
   * List all registered extensions.
   */
  listExtensions(): string[] {
    return Array.from(this.extensions.keys());
  }

  /**
   * Validate a capability reference.
   */
  private validateCapabilityReference(cap: CapabilityReference): { valid: true } | { valid: false; error: string } {
    if (!cap.connectorId || cap.connectorId.length === 0) {
      return { valid: false, error: "connectorId is required" };
    }

    if (!Object.values(CC).includes(cap.capabilityClass)) {
      return { valid: false, error: `invalid capability class: ${cap.capabilityClass}` };
    }

    if (!Object.values(TT).includes(cap.targetClass)) {
      return { valid: false, error: `invalid target class: ${cap.targetClass}` };
    }

    return { valid: true };
  }
}

// ============================================================================
// Factory
// ============================================================================

export function createCapabilityRegistry(): CapabilityRegistry {
  return new CapabilityRegistry();
}

// ============================================================================
// Contract Validation
// ============================================================================

export function validateExtensionContract(
  contract: ExtensionContract,
): { valid: true } | { valid: false; errors: string[] } {
  const errors: string[] = [];

  if (!contract.contractVersion) {
    errors.push("contractVersion is required");
  }

  if (!Array.isArray(contract.extensions) || contract.extensions.length === 0) {
    errors.push("at least one extension is required");
  }

  for (const ext of contract.extensions) {
    if (!ext.extensionId) {
      errors.push("extensionId is required for all extensions");
    }
    if (!ext.extensionVersion) {
      errors.push("extensionVersion is required for all extensions");
    }
  }

  if (!contract.metadata?.author) {
    errors.push("metadata.author is required");
  }

  if (!contract.metadata?.license) {
    errors.push("metadata.license is required");
  }

  return errors.length === 0 ? { valid: true } : { valid: false, errors };
}

// ============================================================================
// Boundary Checking
// ============================================================================

export function checkExtensionBoundaries(
  extension: CapabilityExtension,
  registry: CapabilityRegistry,
): BoundaryCheckResult {
  const violations: BoundaryViolation[] = [];

  // Check required capabilities are available
  for (const required of extension.requires) {
    const registration = registry.getCapability(required.connectorId);
    if (!registration) {
      violations.push({
        type: "unauthorized_capability",
        extensionId: extension.extensionId,
        message: `requires unavailable capability: ${required.connectorId}`,
        details: { requiredCapability: required },
      });
    }
  }

  // Check for capability conflicts
  for (const provided of extension.provides) {
    const existing = registry.getCapability(provided.connectorId);
    if (existing && existing.providedBy !== extension.extensionId) {
      violations.push({
        type: "unauthorized_capability",
        extensionId: extension.extensionId,
        message: `capability ${provided.connectorId} is already provided by ${existing.providedBy}`,
        details: { conflictingCapability: provided, existingProvider: existing.providedBy },
      });
    }
  }

  return {
    allowed: violations.length === 0,
    violations,
  };
}
