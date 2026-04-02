import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { resolveAgentConfig } from "../../agents/agent-scope.js";
import { runWithModelFallback } from "../../agents/model-fallback.js";
import { runEmbeddedPiAgent } from "../../agents/pi-embedded.js";
import type { ReplyPayload } from "../../auto-reply/types.js";
import { normalizeUsage } from "../../agents/usage.js";
import type {
  AgentDefaultsConfig,
  AgentModelListConfig,
  AgentSecurityReviewConfig,
} from "../../config/types.agent-defaults.js";
import type { OpenClawConfig } from "../../config/types.openclaw.js";
import type { SessionUsageAccounting } from "../../config/sessions/types.js";
import {
  DEFAULT_SECURITY_REVIEW_CONFIG,
  type SecurityReviewContext,
  type SecurityReviewFinding,
  type SecurityReviewPacket,
  type SecurityReviewResult,
  resolveSecurityReviewMode,
} from "../../core/security/reviewer.js";
import {
  buildDeterministicInputReview,
  buildDeterministicOutputReview,
  buildDeterministicToolReview,
  buildInputReviewPacket,
  buildOutputReviewPacket,
  buildReviewerPrompt,
  buildToolReviewPacket,
} from "../../function/security/review-packets.js";
import { estimateUsageCost, resolveModelCostConfig } from "../../utils/usage-format.js";

const reviewContextByRunId = new Map<string, SecurityReviewContext>();

function mergeUsageAccounting(
  current: SessionUsageAccounting | undefined,
  next: SessionUsageAccounting | undefined,
): SessionUsageAccounting | undefined {
  if (!next) {
    return current;
  }
  if (!current) {
    return { ...next };
  }
  return {
    input: current.input + next.input,
    output: current.output + next.output,
    cacheRead: current.cacheRead + next.cacheRead,
    cacheWrite: current.cacheWrite + next.cacheWrite,
    totalTokens: current.totalTokens + next.totalTokens,
    totalCost: current.totalCost + next.totalCost,
    inputCost: current.inputCost + next.inputCost,
    outputCost: current.outputCost + next.outputCost,
    cacheReadCost: current.cacheReadCost + next.cacheReadCost,
    cacheWriteCost: current.cacheWriteCost + next.cacheWriteCost,
    count: current.count + next.count,
    provider: next.provider ?? current.provider,
    model: next.model ?? current.model,
  };
}

function buildReviewerUsageAccounting(params: {
  config?: OpenClawConfig;
  provider?: string;
  model?: string;
  usageRaw?: {
    input?: number;
    output?: number;
    cacheRead?: number;
    cacheWrite?: number;
    total?: number;
  } | null;
}): SessionUsageAccounting | undefined {
  const usage = normalizeUsage(params.usageRaw);
  if (!usage) {
    return undefined;
  }
  const input = usage.input ?? 0;
  const output = usage.output ?? 0;
  const cacheRead = usage.cacheRead ?? 0;
  const cacheWrite = usage.cacheWrite ?? 0;
  const totalTokens = usage.total ?? input + output + cacheRead + cacheWrite;
  const cost = resolveModelCostConfig({
    provider: params.provider,
    model: params.model,
    config: params.config,
  });
  const totalCost = estimateUsageCost({ usage, cost }) ?? 0;
  return {
    input,
    output,
    cacheRead,
    cacheWrite,
    totalTokens,
    totalCost,
    inputCost: cost ? (input * cost.input) / 1_000_000 : 0,
    outputCost: cost ? (output * cost.output) / 1_000_000 : 0,
    cacheReadCost: cost ? (cacheRead * cost.cacheRead) / 1_000_000 : 0,
    cacheWriteCost: cost ? (cacheWrite * cost.cacheWrite) / 1_000_000 : 0,
    count: 1,
    provider: params.provider,
    model: params.model,
  };
}

function resolveSecurityReviewConfig(params: {
  config?: OpenClawConfig;
  agentId?: string;
}): AgentSecurityReviewConfig {
  const agentConfig =
    params.config && params.agentId ? resolveAgentConfig(params.config, params.agentId) : undefined;
  return {
    ...DEFAULT_SECURITY_REVIEW_CONFIG,
    ...params.config?.agents?.defaults?.securityReview,
    ...agentConfig?.securityReview,
  };
}

function coerceModelListConfig(model: unknown): AgentModelListConfig | undefined {
  if (typeof model === "string") {
    const trimmed = model.trim();
    return trimmed ? { primary: trimmed, fallbacks: [] } : undefined;
  }
  if (!model || typeof model !== "object") {
    return undefined;
  }
  const primary = "primary" in model && typeof model.primary === "string" ? model.primary.trim() : "";
  const fallbacks =
    "fallbacks" in model && Array.isArray(model.fallbacks)
      ? model.fallbacks
          .filter((entry): entry is string => typeof entry === "string")
          .map((entry) => entry.trim())
          .filter(Boolean)
      : [];
  if (!primary && fallbacks.length === 0) {
    return undefined;
  }
  return {
    primary: primary || undefined,
    fallbacks,
  };
}

function resolveReviewerModelSelection(params: {
  config?: OpenClawConfig;
  agentId?: string;
  securityReview?: AgentSecurityReviewConfig;
}): AgentModelListConfig | undefined {
  const reviewModel = coerceModelListConfig(params.securityReview?.model);
  if (reviewModel?.primary || reviewModel?.fallbacks?.length) {
    return reviewModel;
  }
  const agentConfig = params.config && params.agentId ? resolveAgentConfig(params.config, params.agentId) : undefined;
  return coerceModelListConfig(
    agentConfig?.subagents?.model ?? params.config?.agents?.defaults?.subagents?.model,
  );
}

function splitModelRef(modelRef?: string): { provider?: string; model?: string } {
  const trimmed = modelRef?.trim();
  if (!trimmed) {
    return {};
  }
  const slash = trimmed.indexOf("/");
  if (slash <= 0 || slash === trimmed.length - 1) {
    return { model: trimmed };
  }
  return {
    provider: trimmed.slice(0, slash),
    model: trimmed.slice(slash + 1),
  };
}

function extractReviewerText(payloads: ReplyPayload[] | undefined): string {
  return (payloads ?? [])
    .map((payload) => payload.text ?? "")
    .filter(Boolean)
    .join("\n")
    .trim();
}

function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }
  return trimmed;
}

function parseReviewerJson(text: string): Partial<SecurityReviewResult> | null {
  try {
    const parsed = JSON.parse(stripJsonFence(text));
    return parsed && typeof parsed === "object" ? (parsed as Partial<SecurityReviewResult>) : null;
  } catch {
    return null;
  }
}

async function runReviewerModel(params: {
  config?: OpenClawConfig;
  agentId?: string;
  sessionKey?: string;
  workspaceDir: string;
  packet: SecurityReviewPacket;
  securityReview?: AgentSecurityReviewConfig;
}): Promise<(Partial<SecurityReviewResult> & { reviewerUsage?: SessionUsageAccounting }) | null> {
  if (params.securityReview?.enabled === false) {
    return null;
  }
  const mode = resolveSecurityReviewMode(params.securityReview);
  if (mode === "deterministic") {
    return null;
  }
  const modelSelection = resolveReviewerModelSelection({
    config: params.config,
    agentId: params.agentId,
    securityReview: params.securityReview,
  });
  const split = splitModelRef(modelSelection?.primary);
  if (!split.provider || !split.model) {
    return null;
  }
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "bulge-security-review-"));
  const sessionFile = path.join(tempDir, "session.jsonl");
  try {
    const prompt = buildReviewerPrompt(params.packet);
    const result = await runWithModelFallback({
      cfg: params.config,
      provider: split.provider,
      model: split.model,
      runId: `${params.packet.runId}-security-${params.packet.stage}`,
      fallbacksOverride: modelSelection?.fallbacks ?? [],
      run: async (provider, model) =>
        runEmbeddedPiAgent({
          sessionId: `security-review-${params.packet.runId}`,
          trigger: "security-review",
          sessionFile,
          workspaceDir: params.workspaceDir,
          config: params.config,
          prompt,
          images: undefined,
          clientTools: [],
          provider,
          model,
          timeoutMs: 60_000,
          runId: `${params.packet.runId}-security-${params.packet.stage}`,
          disableTools: true,
          shouldEmitToolOutput: () => false,
          shouldEmitToolResult: () => false,
          bootstrapContextMode: "lightweight",
          bootstrapContextRunKind: "default",
          suppressToolErrorWarnings: true,
          inputProvenance: undefined,
          streamParams: undefined,
          ownerNumbers: [],
          extraSystemPrompt:
            "You are an isolated security reviewer. You have no authority to execute tasks. Return JSON only.",
        }),
    });
    const parsed = parseReviewerJson(extractReviewerText(result.result.payloads));
    if (!parsed) {
      return null;
    }
    return {
      ...parsed,
      reviewerModel: `${result.provider}/${result.model}`,
      reviewerUsage: buildReviewerUsageAccounting({
        config: params.config,
        provider: result.provider,
        model: result.model,
        usageRaw: result.result?.meta?.agentMeta?.usage ?? null,
      }),
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

function mergeFindings(
  ...findingSets: Array<SecurityReviewFinding[] | undefined>
): SecurityReviewFinding[] {
  return findingSets.flatMap((set) => set ?? []);
}

export function registerSecurityReviewContext(context: SecurityReviewContext): void {
  reviewContextByRunId.set(context.runId, context);
}

export function getSecurityReviewContext(runId?: string): SecurityReviewContext | undefined {
  if (!runId) {
    return undefined;
  }
  return reviewContextByRunId.get(runId);
}

export function clearSecurityReviewContext(runId?: string): void {
  if (!runId) {
    return;
  }
  reviewContextByRunId.delete(runId);
}

function updateSecurityReviewContext(params: {
  runId: string;
  sessionId?: string;
  sessionKey?: string;
  agentId?: string;
  findings?: SecurityReviewFinding[];
  toolName?: string;
  taskSummary?: string;
  sanitizedPrompt?: string;
  reviewerUsage?: SessionUsageAccounting;
}) {
  const current = reviewContextByRunId.get(params.runId) ?? {
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    taskSummary: "",
    sanitizedPrompt: "",
    toolNames: [],
    findings: [],
  };
  reviewContextByRunId.set(params.runId, {
    ...current,
    taskSummary: params.taskSummary ?? current.taskSummary,
    sanitizedPrompt: params.sanitizedPrompt ?? current.sanitizedPrompt,
    findings: [...current.findings, ...(params.findings ?? [])],
    reviewerUsage: mergeUsageAccounting(current.reviewerUsage, params.reviewerUsage),
    toolNames:
      params.toolName && !current.toolNames.includes(params.toolName)
        ? [...current.toolNames, params.toolName]
        : current.toolNames,
  });
}

export async function reviewAgentInput(params: {
  config?: OpenClawConfig;
  agentId?: string;
  runId: string;
  sessionId?: string;
  sessionKey?: string;
  workspaceDir: string;
  rawUserText: string;
  candidateMainPrompt: string;
}): Promise<SecurityReviewResult> {
  const securityReview = resolveSecurityReviewConfig({
    config: params.config,
    agentId: params.agentId,
  });
  const placeholder = securityReview?.redactionPlaceholder;
  const packet = buildInputReviewPacket({
    runId: params.runId,
    rawUserText: params.rawUserText,
    candidateMainPrompt: params.candidateMainPrompt,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    maxPacketChars: securityReview?.maxPacketChars,
  });
  const deterministic = buildDeterministicInputReview(packet, placeholder);
  const modelResult = await runReviewerModel({
    config: params.config,
    agentId: params.agentId,
    sessionKey: params.sessionKey,
    workspaceDir: params.workspaceDir,
    packet,
    securityReview,
  });
  const result: SecurityReviewResult = {
    decision:
      modelResult?.decision ??
      (deterministic.findings.length > 0 ? "redact" : "allow"),
    sanitizedText: modelResult?.sanitizedText ?? deterministic.sanitizedText,
    taskSummary: modelResult?.taskSummary ?? deterministic.taskSummary,
    findings: mergeFindings(deterministic.findings, modelResult?.findings),
    reason: modelResult?.reason,
    reviewerModel: modelResult?.reviewerModel,
  };
  registerSecurityReviewContext({
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    taskSummary: result.taskSummary,
    sanitizedPrompt: result.sanitizedText,
    toolNames: [],
    findings: result.findings,
    reviewerUsage: modelResult?.reviewerUsage,
  });
  return result;
}

export async function reviewToolCall(params: {
  config?: OpenClawConfig;
  agentId?: string;
  runId: string;
  sessionId?: string;
  sessionKey?: string;
  workspaceDir: string;
  toolName: string;
  params: unknown;
  toolCallId?: string;
}): Promise<SecurityReviewResult> {
  const context = getSecurityReviewContext(params.runId);
  const securityReview = resolveSecurityReviewConfig({
    config: params.config,
    agentId: params.agentId,
  });
  const packet = buildToolReviewPacket({
    runId: params.runId,
    toolName: params.toolName,
    params: params.params,
    toolCallId: params.toolCallId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    taskSummary: context?.taskSummary,
    sanitizedUserIntent: context?.sanitizedPrompt,
    priorToolNames: context?.toolNames ?? [],
    maxPacketChars: securityReview?.maxPacketChars,
  });
  const deterministic = buildDeterministicToolReview(packet, securityReview?.redactionPlaceholder);
  const modelResult = await runReviewerModel({
    config: params.config,
    agentId: params.agentId,
    sessionKey: params.sessionKey,
    workspaceDir: params.workspaceDir,
    packet,
    securityReview,
  });
  const findings = mergeFindings(context?.findings, deterministic.findings, modelResult?.findings);
  const hasHardBehaviorFindings = findings.some(
    (finding) => finding.kind === "exfiltration" || finding.kind === "drift",
  );
  const hasPolicyFindings = findings.some((finding) => finding.kind === "policy");
  updateSecurityReviewContext({
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    findings,
    toolName: params.toolName,
    reviewerUsage: modelResult?.reviewerUsage,
  });
  const decision =
    hasHardBehaviorFindings || modelResult?.decision === "deny"
      ? "deny"
      : modelResult?.decision === "require_approval"
        ? "require_approval"
        : hasPolicyFindings
          ? "require_approval"
          : modelResult?.decision ??
            (deterministic.findings.length > 0 ? "redact" : "allow");
  return {
    decision,
    adjustedParams: modelResult?.adjustedParams ?? deterministic.adjustedParams,
    findings,
    reason: modelResult?.reason,
    reviewerModel: modelResult?.reviewerModel,
    taskSummary: context?.taskSummary,
  };
}

export async function reviewOutputText(params: {
  config?: OpenClawConfig;
  agentId?: string;
  runId: string;
  sessionId?: string;
  sessionKey?: string;
  workspaceDir: string;
  candidateText: string;
}): Promise<SecurityReviewResult> {
  const context = getSecurityReviewContext(params.runId);
  const securityReview = resolveSecurityReviewConfig({
    config: params.config,
    agentId: params.agentId,
  });
  const packet = buildOutputReviewPacket({
    runId: params.runId,
    candidateText: params.candidateText,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    taskSummary: context?.taskSummary,
    maxPacketChars: securityReview?.maxPacketChars,
  });
  const deterministic = buildDeterministicOutputReview(packet, securityReview?.redactionPlaceholder);
  const modelResult = await runReviewerModel({
    config: params.config,
    agentId: params.agentId,
    sessionKey: params.sessionKey,
    workspaceDir: params.workspaceDir,
    packet,
    securityReview,
  });
  const findings = mergeFindings(context?.findings, deterministic.findings, modelResult?.findings);
  updateSecurityReviewContext({
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    agentId: params.agentId,
    findings,
    reviewerUsage: modelResult?.reviewerUsage,
  });
  return {
    decision:
      modelResult?.decision ?? (deterministic.findings.length > 0 ? "redact" : "allow"),
    sanitizedText: modelResult?.sanitizedText ?? deterministic.sanitizedText,
    findings,
    reason: modelResult?.reason,
    reviewerModel: modelResult?.reviewerModel,
    taskSummary: context?.taskSummary,
  };
}
