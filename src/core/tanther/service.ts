/**
 * Tanther Service Initialization
 * 
 * Provides unified initialization and cleanup for the Tanther execution
 * authority system. This replaces the Python subprocess adapter with native
 * TypeScript implementation.
 */

import { getExecAuthorityService, resetExecAuthorityService } from "./exec-authority.js";
import { StateController, createStateController } from "./state-controller.js";
import { GuardEngine } from "./guard-engine.js";

export interface TantherServiceOptions {
  /** Enable verbose logging */
  debug?: boolean;
}

export interface TantherService {
  /** Service state controller */
  stateController: StateController;
  /** Service guard engine */
  guardEngine: GuardEngine;
  /** Service options */
  options: TantherServiceOptions;
  /** Clean up resources */
  dispose(): void;
}

let globalService: TantherService | null = null;

/**
 * Initialize the Tanther service.
 * This should be called once at application startup.
 */
export function initTantherService(options: TantherServiceOptions = {}): TantherService {
  if (globalService) {
    if (options.debug) {
      console.log("[Tanther] Service already initialized, returning existing instance");
    }
    return globalService;
  }

  if (options.debug) {
    console.log("[Tanther] Initializing native TypeScript service...");
  }

  // Initialize the exec authority service (singleton)
  const execService = getExecAuthorityService();

  const service: TantherService = {
    stateController: createStateController(),
    guardEngine: new GuardEngine(),
    options,
    dispose() {
      if (options.debug) {
        console.log("[Tanther] Disposing service...");
      }
      resetExecAuthorityService();
      globalService = null;
    },
  };

  globalService = service;

  if (options.debug) {
    console.log("[Tanther] Service initialized successfully");
  }

  return service;
}

/**
 * Get the initialized Tanther service.
 * Throws if the service has not been initialized.
 */
export function getTantherService(): TantherService {
  if (!globalService) {
    // Auto-initialize with defaults
    return initTantherService();
  }
  return globalService;
}

/**
 * Check if the Tanther service is initialized.
 */
export function isTantherServiceInitialized(): boolean {
  return globalService !== null;
}

/**
 * Reset the Tanther service (for testing).
 */
export function resetTantherService(): void {
  if (globalService) {
    globalService.dispose();
  }
  globalService = null;
}

// Re-export exec authority functions for convenience
export {
  getExecAuthorityService,
  resetExecAuthorityService,
  initExecApprovalAuthority,
  prepareExecRunAuthority,
  resolveExecApprovalAuthority,
  matchExecApprovalAuthority,
  recordExecPostExecution,
  consumeExecApprovalAuthority,
  evaluateExecPolicy,
} from "./exec-authority.js";

// Re-export types
export type {
  ExecAuthorityService,
  ExecAuthorityRecord,
  ExecAuthorityStage,
  ExecAuthorityMatchResult,
  ExecPostExecutionRecord,
  ExecPolicyDecision,
  ExecApprovalRequest,
} from "./exec-authority.js";

// Note: ExecApprovalDecision is defined in infra/exec-approvals.ts
