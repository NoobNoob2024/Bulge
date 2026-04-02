/**
 * Extension Lifecycle Manager
 * 
 * Manages the lifecycle of extensions from registration to retirement.
 * Part of Layer 3: Expansion (Bounded Extension Admission)
 */

// ============================================================================
// Types
// ============================================================================

export enum ExtensionState {
  REGISTERING = "REGISTERING",
  ACTIVE = "ACTIVE",
  DEGRADED = "DEGRADED",
  SUSPENDED = "SUSPENDED",
  UNREGISTERING = "UNREGISTERING",
  RETIRED = "RETIRED",
}

export interface LifecycleTransition {
  readonly from: ExtensionState;
  readonly to: ExtensionState;
  readonly reason: string;
  readonly actor: string;
  readonly timestamp: Date;
}

export interface LifecycleEvent {
  readonly eventId: string;
  readonly extensionId: string;
  readonly type: "state_change" | "health_check" | "error" | "maintenance";
  readonly timestamp: Date;
  readonly data: Record<string, unknown>;
}

export interface HealthStatus {
  readonly healthy: boolean;
  readonly lastCheckAt: Date;
  readonly checks: HealthCheck[];
  readonly summary: string;
}

export interface HealthCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly message: string;
  readonly duration: number;
}

interface ExtensionLifecycleRecord {
  readonly extensionId: string;
  currentState: ExtensionState;
  readonly transitions: LifecycleTransition[];
  readonly events: LifecycleEvent[];
  healthStatus: HealthStatus | null;
}

// ============================================================================
// Extension Lifecycle Manager
// ============================================================================

export class ExtensionLifecycleManager {
  private extensions: Map<string, ExtensionLifecycleRecord> = new Map();

  /**
   * Register a new extension.
   */
  register(extensionId: string): { ok: true } | { ok: false; error: string } {
    if (this.extensions.has(extensionId)) {
      return { ok: false, error: `Extension ${extensionId} is already registered` };
    }

    const record: ExtensionLifecycleRecord = {
      extensionId,
      currentState: ExtensionState.REGISTERING,
      transitions: [],
      events: [],
      healthStatus: null,
    };

    this.extensions.set(extensionId, record);
    
    // Auto-transition to ACTIVE
    this.transition(extensionId, ExtensionState.ACTIVE, "Registration complete", "system");
    
    return { ok: true };
  }

  /**
   * Transition an extension to a new state.
   */
  transition(
    extensionId: string,
    toState: ExtensionState,
    reason: string,
    actor: string,
  ): { ok: true } | { ok: false; error: string } {
    const record = this.extensions.get(extensionId);
    if (!record) {
      return { ok: false, error: `Extension ${extensionId} not found` };
    }

    const fromState = record.currentState;
    
    // Validate transition
    if (!this.isValidTransition(fromState, toState)) {
      return { 
        ok: false, 
        error: `Invalid transition from ${fromState} to ${toState}`,
      };
    }

    const transition: LifecycleTransition = {
      from: fromState,
      to: toState,
      reason,
      actor,
      timestamp: new Date(),
    };

    record.transitions.push(transition);
    record.currentState = toState;

    this.addEvent(extensionId, "state_change", { transition });

    return { ok: true };
  }

  /**
   * Update health status for an extension.
   */
  updateHealth(extensionId: string, health: HealthStatus): void {
    const record = this.extensions.get(extensionId);
    if (!record) {return;}

    record.healthStatus = health;

    // Auto-transition based on health
    if (!health.healthy && record.currentState === ExtensionState.ACTIVE) {
      this.transition(extensionId, ExtensionState.DEGRADED, "Health check failed", "health-monitor");
    }

    if (health.healthy && record.currentState === ExtensionState.DEGRADED) {
      this.transition(extensionId, ExtensionState.ACTIVE, "Health recovered", "health-monitor");
    }

    this.addEvent(extensionId, "health_check", { health });
  }

  /**
   * Get the current state of an extension.
   */
  getState(extensionId: string): ExtensionState | null {
    return this.extensions.get(extensionId)?.currentState ?? null;
  }

  /**
   * Get the health status of an extension.
   */
  getHealth(extensionId: string): HealthStatus | null {
    return this.extensions.get(extensionId)?.healthStatus ?? null;
  }

  /**
   * Get transition history for an extension.
   */
  getTransitions(extensionId: string): readonly LifecycleTransition[] {
    return Object.freeze([...(this.extensions.get(extensionId)?.transitions ?? [])]);
  }

  /**
   * Unregister an extension.
   */
  unregister(extensionId: string, reason: string): boolean {
    const record = this.extensions.get(extensionId);
    if (!record) {return false;}

    this.transition(extensionId, ExtensionState.UNREGISTERING, reason, "system");
    this.transition(extensionId, ExtensionState.RETIRED, "Unregistration complete", "system");

    // Note: We keep the record for audit but mark as retired
    return true;
  }

  /**
   * List all extensions and their states.
   */
  listExtensions(): Array<{ extensionId: string; state: ExtensionState }> {
    return Array.from(this.extensions.entries()).map(([id, record]) => ({
      extensionId: id,
      state: record.currentState,
    }));
  }

  /**
   * List extensions in a specific state.
   */
  listByState(state: ExtensionState): string[] {
    return Array.from(this.extensions.entries())
      .filter(([, record]) => record.currentState === state)
      .map(([id]) => id);
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private isValidTransition(from: ExtensionState, to: ExtensionState): boolean {
    const validTransitions: Record<ExtensionState, ExtensionState[]> = {
      [ExtensionState.REGISTERING]: [ExtensionState.ACTIVE, ExtensionState.RETIRED],
      [ExtensionState.ACTIVE]: [ExtensionState.DEGRADED, ExtensionState.SUSPENDED, ExtensionState.UNREGISTERING],
      [ExtensionState.DEGRADED]: [ExtensionState.ACTIVE, ExtensionState.SUSPENDED, ExtensionState.UNREGISTERING],
      [ExtensionState.SUSPENDED]: [ExtensionState.ACTIVE, ExtensionState.UNREGISTERING],
      [ExtensionState.UNREGISTERING]: [ExtensionState.RETIRED],
      [ExtensionState.RETIRED]: [],
    };

    return validTransitions[from]?.includes(to) ?? false;
  }

  private addEvent(
    extensionId: string,
    type: LifecycleEvent["type"],
    data: Record<string, unknown>,
  ): void {
    const record = this.extensions.get(extensionId);
    if (!record) {return;}

    const event: LifecycleEvent = {
      eventId: `evt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      extensionId,
      type,
      timestamp: new Date(),
      data,
    };

    record.events.push(event);
  }
}

// ============================================================================
// Factory
// ============================================================================

export function createExtensionLifecycleManager(): ExtensionLifecycleManager {
  return new ExtensionLifecycleManager();
}

// ============================================================================
// Health Monitoring
// ============================================================================

export async function monitorExtensionHealth(
  extensionId: string,
  checks: Array<() => Promise<HealthCheck>>,
): Promise<HealthStatus> {
  const results: HealthCheck[] = [];
  let allPassed = true;

  for (const check of checks) {
    try {
      const start = Date.now();
      const result = await check();
      const duration = Date.now() - start;
      
      results.push({ ...result, duration });
      
      if (!result.passed) {
        allPassed = false;
      }
    } catch (error) {
      results.push({
        name: "unknown",
        passed: false,
        message: String(error),
        duration: 0,
      });
      allPassed = false;
    }
  }

  return {
    healthy: allPassed,
    lastCheckAt: new Date(),
    checks: results,
    summary: allPassed 
      ? "All health checks passed" 
      : `${results.filter((r) => !r.passed).length} health check(s) failed`,
  };
}
