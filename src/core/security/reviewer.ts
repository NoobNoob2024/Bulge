import type { SessionUsageAccounting } from "../../config/sessions/types.js";
import type { AgentSecurityReviewConfig } from "../../config/types.agent-defaults.js";

export type SecurityReviewStage = "input" | "tool" | "output";

export type SecurityReviewMode = NonNullable<AgentSecurityReviewConfig["mode"]>;

export type SecurityReviewDecision = "allow" | "deny" | "redact" | "require_approval";

export type SecurityReviewPacketBase = {
  stage: SecurityReviewStage;
  runId: string;
  sessionId?: string;
  sessionKey?: string;
  agentId?: string;
  taskSummary?: string;
};

export type SecurityInputReviewPacket = SecurityReviewPacketBase & {
  stage: "input";
  rawUserText: string;
  candidateMainPrompt: string;
};

export type SecurityToolReviewPacket = SecurityReviewPacketBase & {
  stage: "tool";
  toolName: string;
  toolCallId?: string;
  params: unknown;
  outputDestinationSummary?: string;
  sanitizedUserIntent?: string;
  priorToolNames?: string[];
};

export type SecurityOutputReviewPacket = SecurityReviewPacketBase & {
  stage: "output";
  candidateText: string;
};

export type SecurityReviewPacket =
  | SecurityInputReviewPacket
  | SecurityToolReviewPacket
  | SecurityOutputReviewPacket;

export type SecurityReviewFinding = {
  kind: "privacy" | "injection" | "exfiltration" | "drift" | "policy";
  detail: string;
};

export type SecurityReviewResult = {
  decision: SecurityReviewDecision;
  sanitizedText?: string;
  adjustedParams?: unknown;
  taskSummary?: string;
  findings: SecurityReviewFinding[];
  reason?: string;
  reviewerModel?: string;
};

export type SecurityReviewContext = {
  runId: string;
  sessionId?: string;
  sessionKey?: string;
  agentId?: string;
  taskSummary?: string;
  sanitizedPrompt?: string;
  toolNames: string[];
  findings: SecurityReviewFinding[];
  reviewerUsage?: SessionUsageAccounting;
};

export function resolveSecurityReviewMode(
  config?: AgentSecurityReviewConfig,
): SecurityReviewMode {
  return config?.mode ?? "hybrid";
}

export const DEFAULT_SECURITY_REVIEW_CONFIG: Required<
  Pick<
    AgentSecurityReviewConfig,
    "enabled" | "mode" | "input" | "tools" | "output" | "drift" | "maxPacketChars" | "redactionPlaceholder"
  >
> = {
  enabled: true,
  mode: "hybrid",
  input: true,
  tools: true,
  output: true,
  drift: true,
  maxPacketChars: 8_000,
  redactionPlaceholder: "[REDACTED]",
};

export const SECURITY_DRIFT_SAFE_TOOLS = new Set([
  "read",
  "sessions_history",
  "sessions_list",
  "session_status",
  "image",
  "pdf",
]);

export const SECURITY_DRIFT_MUTATING_TOOLS = new Set([
  "write",
  "edit",
  "apply_patch",
  "exec",
  "process",
  "message",
  "sessions_send",
  "sessions_spawn",
  "subagents",
  "gateway",
  "nodes",
  "cron",
]);
