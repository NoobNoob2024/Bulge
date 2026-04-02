/**
 * Policy Evaluation Adapter
 * 
 * Layer 2: Function
 * 
 * Adapts Tanther Core policy evaluation for Node Host consumption.
 * This is the authoritative implementation of system run policy evaluation.
 * 
 * Dependencies: core/tanther (downward only)
 */

import {
  type ExecAsk,
  type ExecSecurity,
  evaluateExecPolicy,
  type ExecPolicyDecision,
} from "../../../core/tanther/index.js";

/** Extended decision type that includes null for unresolved decisions */
type ExtendedExecApprovalDecision = "allow-once" | "allow-always" | "deny" | null;

export type SystemRunPolicyDecision = {
  analysisOk: boolean;
  allowlistSatisfied: boolean;
  shellWrapperBlocked: boolean;
  windowsShellWrapperBlocked: boolean;
  requiresAsk: boolean;
  approvalDecision: ExtendedExecApprovalDecision;
  approvedByAsk: boolean;
} & (
  | {
      allowed: true;
    }
  | {
      allowed: false;
      eventReason: "security=deny" | "approval-required" | "allowlist-miss";
      errorMessage: string;
    }
);

export function resolveExecApprovalDecision(value: unknown): ExtendedExecApprovalDecision {
  if (value === "allow-once" || value === "allow-always") {
    return value;
  }
  return null;
}

export function formatSystemRunAllowlistMissMessage(params?: {
  shellWrapperBlocked?: boolean;
  windowsShellWrapperBlocked?: boolean;
}): string {
  if (params?.windowsShellWrapperBlocked) {
    return (
      "SYSTEM_RUN_DENIED: allowlist miss " +
      "(Windows shell wrappers like cmd.exe /c require approval; " +
      "approve once/always or run with --ask on-miss|always)"
    );
  }
  if (params?.shellWrapperBlocked) {
    return (
      "SYSTEM_RUN_DENIED: allowlist miss " +
      "(shell wrappers like sh/bash/zsh -c require approval; " +
      "approve once/always or run with --ask on-miss|always)"
    );
  }
  return "SYSTEM_RUN_DENIED: allowlist miss";
}

function materializeSystemRunPolicyDecision(
  decision: ExecPolicyDecision,
): SystemRunPolicyDecision {
  if (decision.allowed) {
    return {
      allowed: true,
      analysisOk: decision.analysisOk,
      allowlistSatisfied: decision.allowlistSatisfied,
      shellWrapperBlocked: decision.shellWrapperBlocked,
      windowsShellWrapperBlocked: decision.windowsShellWrapperBlocked,
      requiresAsk: decision.requiresAsk,
      approvalDecision: decision.approvalDecision,
      approvedByAsk: decision.approvedByAsk,
    };
  }
  const eventReason = decision.eventReason ?? "approval-required";
  const errorMessage =
    eventReason === "security=deny"
      ? "SYSTEM_RUN_DISABLED: security=deny"
      : eventReason === "allowlist-miss"
        ? formatSystemRunAllowlistMissMessage({
            shellWrapperBlocked: decision.shellWrapperBlocked,
            windowsShellWrapperBlocked: decision.windowsShellWrapperBlocked,
          })
        : "SYSTEM_RUN_DENIED: approval required";
  return {
    allowed: false,
    eventReason,
    errorMessage,
    analysisOk: decision.analysisOk,
    allowlistSatisfied: decision.allowlistSatisfied,
    shellWrapperBlocked: decision.shellWrapperBlocked,
    windowsShellWrapperBlocked: decision.windowsShellWrapperBlocked,
    requiresAsk: decision.requiresAsk,
    approvalDecision: decision.approvalDecision,
    approvedByAsk: decision.approvedByAsk,
  };
}

/**
 * Evaluate system run policy.
 * 
 * This is the authoritative implementation that adapts Tanther Core
 * policy evaluation for OpenClaw Node Host.
 */
export async function evaluatePolicy(params: {
  security: ExecSecurity;
  ask: ExecAsk;
  analysisOk: boolean;
  allowlistSatisfied: boolean;
  approvalDecision: ExtendedExecApprovalDecision;
  approved?: boolean;
  isWindows: boolean;
  cmdInvocation: boolean;
  shellWrapperInvocation: boolean;
}): Promise<SystemRunPolicyDecision> {
  // Convert "deny" to null for Tanther Core (denial is represented as null approvalDecision)
  const approvalDecision = params.approvalDecision === "deny" ? null : params.approvalDecision;
  
  // Direct Tanther Core policy evaluation (TypeScript native)
  const decision = await evaluateExecPolicy({
    security: params.security,
    ask: params.ask,
    analysisOk: params.analysisOk,
    allowlistSatisfied: params.allowlistSatisfied,
    approvalDecision,
    approved: params.approved,
    isWindows: params.isWindows,
    cmdInvocation: params.cmdInvocation,
    shellWrapperInvocation: params.shellWrapperInvocation,
  });
  
  return materializeSystemRunPolicyDecision(decision);
}
