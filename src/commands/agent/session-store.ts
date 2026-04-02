import { setCliSessionId } from "../../agents/cli-session.js";
import { resolveContextTokensForModel } from "../../agents/context.js";
import { DEFAULT_CONTEXT_TOKENS } from "../../agents/defaults.js";
import { isCliProvider } from "../../agents/model-selection.js";
import { deriveSessionTotalTokens, hasNonzeroUsage } from "../../agents/usage.js";
import type { OpenClawConfig } from "../../config/config.js";
import type { SessionHiddenUsage, SessionUsageAccounting } from "../../config/sessions/types.js";
import {
  mergeSessionEntry,
  setSessionRuntimeModel,
  type SessionEntry,
  updateSessionStore,
} from "../../config/sessions.js";
import { getSecurityReviewContext } from "../../gnu-auto/security/reviewer.js";

type RunResult = Awaited<
  ReturnType<(typeof import("../../agents/pi-embedded.js"))["runEmbeddedPiAgent"]>
>;

export async function updateSessionStoreAfterAgentRun(params: {
  cfg: OpenClawConfig;
  runId: string;
  contextTokensOverride?: number;
  sessionId: string;
  sessionKey: string;
  storePath: string;
  sessionStore: Record<string, SessionEntry>;
  defaultProvider: string;
  defaultModel: string;
  fallbackProvider?: string;
  fallbackModel?: string;
  result: RunResult;
}) {
  const {
    cfg,
    sessionId,
    sessionKey,
    storePath,
    sessionStore,
    defaultProvider,
    defaultModel,
    fallbackProvider,
    fallbackModel,
    result,
  } = params;

  const usage = result.meta.agentMeta?.usage;
  const promptTokens = result.meta.agentMeta?.promptTokens;
  const compactionsThisRun = Math.max(0, result.meta.agentMeta?.compactionCount ?? 0);
  const modelUsed = result.meta.agentMeta?.model ?? fallbackModel ?? defaultModel;
  const providerUsed = result.meta.agentMeta?.provider ?? fallbackProvider ?? defaultProvider;
  const contextTokens =
    resolveContextTokensForModel({
      cfg,
      provider: providerUsed,
      model: modelUsed,
      contextTokensOverride: params.contextTokensOverride,
      fallbackContextTokens: DEFAULT_CONTEXT_TOKENS,
    }) ?? DEFAULT_CONTEXT_TOKENS;

  const reviewerUsage = getSecurityReviewContext(params.runId)?.reviewerUsage;

  const mergeUsageAccounting = (
    current: SessionUsageAccounting | undefined,
    next: SessionUsageAccounting | undefined,
  ): SessionUsageAccounting | undefined => {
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
  };

  const mergeHiddenUsage = (
    current: SessionHiddenUsage | undefined,
    next: SessionHiddenUsage | undefined,
  ): SessionHiddenUsage | undefined => {
    if (!next) {
      return current;
    }
    return {
      reviewer: mergeUsageAccounting(current?.reviewer, next.reviewer),
      toolSide: mergeUsageAccounting(current?.toolSide, next.toolSide),
      subagents: mergeUsageAccounting(current?.subagents, next.subagents),
    };
  };

  const entry = sessionStore[sessionKey] ?? {
    sessionId,
    updatedAt: Date.now(),
  };
  const next: SessionEntry = {
    ...entry,
    sessionId,
    updatedAt: Date.now(),
    contextTokens,
  };
  setSessionRuntimeModel(next, {
    provider: providerUsed,
    model: modelUsed,
  });
  if (isCliProvider(providerUsed, cfg)) {
    const cliSessionId = result.meta.agentMeta?.sessionId?.trim();
    if (cliSessionId) {
      setCliSessionId(next, providerUsed, cliSessionId);
    }
  }
  next.abortedLastRun = result.meta.aborted ?? false;
  if (result.meta.systemPromptReport) {
    next.systemPromptReport = result.meta.systemPromptReport;
  }
  if (hasNonzeroUsage(usage)) {
    const input = usage.input ?? 0;
    const output = usage.output ?? 0;
    const totalTokens = deriveSessionTotalTokens({
      usage,
      contextTokens,
      promptTokens,
    });
    next.inputTokens = input;
    next.outputTokens = output;
    if (typeof totalTokens === "number" && Number.isFinite(totalTokens) && totalTokens > 0) {
      next.totalTokens = totalTokens;
      next.totalTokensFresh = true;
    } else {
      next.totalTokens = undefined;
      next.totalTokensFresh = false;
    }
    next.cacheRead = usage.cacheRead ?? 0;
    next.cacheWrite = usage.cacheWrite ?? 0;
  }
  if (compactionsThisRun > 0) {
    next.compactionCount = (entry.compactionCount ?? 0) + compactionsThisRun;
  }
  if (reviewerUsage) {
    next.hiddenUsage = mergeHiddenUsage(entry.hiddenUsage, { reviewer: reviewerUsage });
  }
  const persisted = await updateSessionStore(storePath, (store) => {
    const merged = mergeSessionEntry(store[sessionKey], next);
    store[sessionKey] = merged;
    return merged;
  });
  sessionStore[sessionKey] = persisted;
}
