/**
 * OpenClaw-specific contract types for Tanther integration
 * 
 * These types define the interface between Tanther Core and OpenClaw.
 * They are part of the Tanther Core layer but OpenClaw-specific.
 */

/** System run approval binding for node host */
export type SystemRunApprovalBinding = {
  argv: string[];
  cwd: string | null;
  agentId: string | null;
  sessionKey: string | null;
  envHash: string | null;
};

/** File operand that may be modified by the command */
export type SystemRunApprovalFileOperand = {
  argvIndex: number;
  path: string;
  sha256: string;
};

/** System run approval plan */
export type SystemRunApprovalPlan = {
  argv: string[];
  cwd: string | null;
  commandText: string;
  commandPreview?: string | null;
  agentId: string | null;
  sessionKey: string | null;
  mutableFileOperand?: SystemRunApprovalFileOperand | null;
};

/** Payload for execution approval requests */
/** Approval decision type */
export type ExecApprovalDecision = "allow-once" | "allow-always" | "deny";

/** Resolved approval record */
export type ExecApprovalResolved = {
  id: string;
  decision: ExecApprovalDecision;
  resolvedBy?: string | null;
  ts: number;
  request?: ExecApprovalRequestPayload;
};

/** Payload for execution approval requests */
export type ExecApprovalRequestPayload = {
  command: string;
  commandPreview?: string | null;
  commandArgv?: string[];
  // Optional UI-safe env key preview for approval prompts.
  envKeys?: string[];
  systemRunBinding?: SystemRunApprovalBinding | null;
  systemRunPlan?: SystemRunApprovalPlan | null;
  cwd?: string | null;
  nodeId?: string | null;
  host?: string | null;
  security?: string | null;
  ask?: string | null;
  agentId?: string | null;
  resolvedPath?: string | null;
  sessionKey?: string | null;
  turnSourceChannel?: string | null;
  turnSourceTo?: string | null;
  turnSourceAccountId?: string | null;
  turnSourceThreadId?: string | number | null;
};

export type TantherApprovalDecision = "allow-once" | "allow-always";

export type TantherAuthorityFailure = {
  ok: false;
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

export type TantherApprovalResolution = {
  decision: TantherApprovalDecision;
  currentState: string;
  approvalId?: string;
  approverId?: string | null;
  consumedRunIds?: string[] | undefined;
};

export type TantherPostExecResult = {
  success: boolean;
  timedOut: boolean;
  exitCode?: number | null;
  stdout?: string;
  stderr?: string;
  error?: string | null;
};

export type TantherApprovalTransportGrant<TAuthority> = {
  approved: true;
  approvalDecision: TantherApprovalDecision;
  approvalAuthority: TAuthority;
  approvalRequest: ExecApprovalRequestPayload;
};
