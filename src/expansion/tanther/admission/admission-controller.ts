/**
 * Extension Admission Controller
 * 
 * Controls admission of extensions into the system.
 * Part of Layer 3: Expansion (Bounded Extension Admission)
 */

import {
  type CapabilityExtension,
  type BoundaryViolation,
  checkExtensionBoundaries,
  CapabilityRegistry,
} from "../contracts/capability-registry.js";

// ============================================================================
// Types
// ============================================================================

export interface AdmissionRequest {
  readonly extension: CapabilityExtension;
  readonly priority: "critical" | "high" | "normal" | "low";
  readonly requestedAt: Date;
  readonly requester: {
    readonly id: string;
    readonly type: "user" | "system" | "automation";
  };
}

export interface AdmissionDecision {
  readonly admitted: boolean;
  readonly decisionId: string;
  readonly decidedAt: Date;
  readonly reason: string;
  readonly constraints: SandboxConstraint[];
  readonly violations?: BoundaryViolation[];
}

export interface AdmissionPolicy {
  readonly policyId: string;
  readonly version: string;
  readonly rules: AdmissionRule[];
  readonly defaultAction: "admit" | "deny";
}

export interface AdmissionRule {
  readonly ruleId: string;
  readonly condition: (request: AdmissionRequest) => boolean;
  readonly action: "admit" | "deny" | "review";
  readonly priority: number;
}

export interface SandboxConstraint {
  readonly type: "memory" | "cpu" | "timeout" | "filesystem" | "network";
  readonly limit: number | string;
  readonly enforce: boolean;
}

export interface SandboxViolation {
  readonly constraint: SandboxConstraint;
  readonly actual: number | string;
  readonly message: string;
}

// ============================================================================
// Extension Admission Controller
// ============================================================================

export class ExtensionAdmissionController {
  private registry: CapabilityRegistry;
  private policy: AdmissionPolicy;
  private decisions: Map<string, AdmissionDecision> = new Map();

  constructor(registry: CapabilityRegistry, policy: AdmissionPolicy) {
    this.registry = registry;
    this.policy = policy;
  }

  /**
   * Evaluate an admission request.
   */
  evaluate(request: AdmissionRequest): AdmissionDecision {
    const sortedRules = [...this.policy.rules].toSorted((a, b) => b.priority - a.priority);
    
    for (const rule of sortedRules) {
      if (rule.condition(request)) {
        if (rule.action === "deny") {
          return this.createDecision(request, false, `Denied by rule: ${rule.ruleId}`);
        }
        if (rule.action === "admit") {
          break;
        }
        if (rule.action === "review") {
          return this.createDecision(request, false, "Requires manual review", []);
        }
      }
    }

    const boundaryCheck = checkExtensionBoundaries(request.extension, this.registry);
    
    if (!boundaryCheck.allowed) {
      return this.createDecision(
        request,
        false,
        "Boundary check failed",
        [],
        boundaryCheck.violations,
      );
    }

    const constraints = this.generateSandboxConstraints(request);
    return this.createDecision(request, true, "Admitted", constraints);
  }

  /**
   * Admit an extension with automatic registration.
   */
  async admit(request: AdmissionRequest): Promise<AdmissionDecision> {
    const decision = this.evaluate(request);

    if (decision.admitted) {
      const registration = this.registry.registerExtension(request.extension);
      
      if (!registration.ok) {
        return this.createDecision(
          request,
          false,
          `Registration failed: ${registration.errors.join(", ")}`,
        );
      }
    }

    this.decisions.set(decision.decisionId, decision);
    return decision;
  }

  /**
   * Revoke a previously admitted extension.
   */
  revoke(extensionId: string, reason: string): boolean {
    return this.registry.unregisterExtension(extensionId);
  }

  /**
   * Get a stored decision.
   */
  getDecision(decisionId: string): AdmissionDecision | null {
    return this.decisions.get(decisionId) ?? null;
  }

  private createDecision(
    request: AdmissionRequest,
    admitted: boolean,
    reason: string,
    constraints: SandboxConstraint[] = [],
    violations?: BoundaryViolation[],
  ): AdmissionDecision {
    return {
      admitted,
      decisionId: `dec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      decidedAt: new Date(),
      reason,
      constraints,
      violations,
    };
  }

  private generateSandboxConstraints(request: AdmissionRequest): SandboxConstraint[] {
    const constraints: SandboxConstraint[] = [];
    
    const limits: Record<AdmissionRequest["priority"], { memory: string; timeout: number }> = {
      critical: { memory: "1GB", timeout: 300000 },
      high: { memory: "512MB", timeout: 180000 },
      normal: { memory: "256MB", timeout: 60000 },
      low: { memory: "128MB", timeout: 30000 },
    };
    
    const limit = limits[request.priority];
    
    constraints.push({ type: "memory", limit: limit.memory, enforce: true });
    constraints.push({ type: "timeout", limit: limit.timeout, enforce: true });

    for (const constraint of request.extension.sandboxConstraints) {
      constraints.push({
        type: constraint.type as SandboxConstraint["type"],
        limit: constraint.limit,
        enforce: true,
      });
    }

    return constraints;
  }
}

export function createExtensionAdmissionController(
  registry: CapabilityRegistry,
  policy: AdmissionPolicy,
): ExtensionAdmissionController {
  return new ExtensionAdmissionController(registry, policy);
}

// ============================================================================
// Sandbox Policy
// ============================================================================

export class SandboxPolicy {
  private constraints: SandboxConstraint[] = [];

  addConstraint(constraint: SandboxConstraint): void {
    this.constraints.push(constraint);
  }

  removeConstraint(type: SandboxConstraint["type"]): void {
    this.constraints = this.constraints.filter((c) => c.type !== type);
  }

  getConstraints(): readonly SandboxConstraint[] {
    return Object.freeze([...this.constraints]);
  }
}

export function createSandboxPolicy(): SandboxPolicy {
  return new SandboxPolicy();
}
