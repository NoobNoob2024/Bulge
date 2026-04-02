import fs from "node:fs";
import { loadConfig } from "../../config/config.js";
import {
  resolveSessionFilePath,
  resolveSessionFilePathOptions,
} from "../../config/sessions/paths.js";
import type {
  SessionEntry,
  SessionHiddenUsage,
  SessionUsageAccounting,
} from "../../config/sessions/types.js";
import type { SessionsUsageParams } from "../../gateway/protocol/index.js";
import { loadCombinedSessionStoreForGateway, loadSessionEntry } from "./session-store.js";
import type {
  CostUsageSummary,
  DiscoveredSession,
  SessionDailyModelUsage,
  SessionMessageCounts,
  SessionModelUsage,
} from "../../infra/session-cost-usage.js";
import {
  discoverAllSessions,
  loadSessionCostSummary,
  loadSessionLogs,
  loadSessionUsageTimeSeries,
} from "../../infra/session-cost-usage.js";
import { parseAgentSessionKey } from "../../core/routing/session-key.js";
import {
  buildUsageAggregateTail,
  mergeUsageDailyLatency,
  mergeUsageLatency,
} from "../../core/shared/usage-aggregates.js";
import type {
  SessionUsageEntry,
  SessionsUsageAggregates,
  SessionsUsageResult,
} from "../../core/shared/usage-types.js";
import { buildAssistantRoster } from "./assistant-roster.js";
import { parseDateRange } from "./usage-cost.js";

type DiscoveredSessionWithAgent = DiscoveredSession & { agentId: string };

type ResolvedSessionUsageFile = {
  config: ReturnType<typeof loadConfig>;
  entry: SessionEntry | undefined;
  agentId: string | undefined;
  sessionId: string;
  sessionFile: string;
};

type MergedSessionUsageEntry = {
  key: string;
  sessionId: string;
  sessionFile: string;
  label?: string;
  updatedAt: number;
  storeEntry?: SessionEntry;
  firstUserMessage?: string;
};

const emptyTotals = (): CostUsageSummary["totals"] => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  totalCost: 0,
  inputCost: 0,
  outputCost: 0,
  cacheReadCost: 0,
  cacheWriteCost: 0,
  apiOverheadCost: 0,
  apiOverheadEntries: 0,
  missingCostEntries: 0,
});

const mergeTotals = (
  target: CostUsageSummary["totals"],
  source: CostUsageSummary["totals"],
) => {
  target.input += source.input;
  target.output += source.output;
  target.cacheRead += source.cacheRead;
  target.cacheWrite += source.cacheWrite;
  target.totalTokens += source.totalTokens;
  target.totalCost += source.totalCost;
  target.inputCost += source.inputCost;
  target.outputCost += source.outputCost;
  target.cacheReadCost += source.cacheReadCost;
  target.cacheWriteCost += source.cacheWriteCost;
  target.apiOverheadCost += source.apiOverheadCost;
  target.apiOverheadEntries += source.apiOverheadEntries;
  target.missingCostEntries += source.missingCostEntries;
};

const mergeUsageAccounting = (
  target: SessionUsageAccounting | undefined,
  source: SessionUsageAccounting | undefined,
): SessionUsageAccounting | undefined => {
  if (!source) {
    return target;
  }
  if (!target) {
    return { ...source };
  }
  return {
    input: target.input + source.input,
    output: target.output + source.output,
    cacheRead: target.cacheRead + source.cacheRead,
    cacheWrite: target.cacheWrite + source.cacheWrite,
    totalTokens: target.totalTokens + source.totalTokens,
    totalCost: target.totalCost + source.totalCost,
    inputCost: target.inputCost + source.inputCost,
    outputCost: target.outputCost + source.outputCost,
    cacheReadCost: target.cacheReadCost + source.cacheReadCost,
    cacheWriteCost: target.cacheWriteCost + source.cacheWriteCost,
    count: target.count + source.count,
    provider: source.provider ?? target.provider,
    model: source.model ?? target.model,
  };
};

const mergeHiddenUsage = (
  target: SessionHiddenUsage | undefined,
  source: SessionHiddenUsage | undefined,
): SessionHiddenUsage | undefined => {
  if (!source) {
    return target;
  }
  return {
    reviewer: mergeUsageAccounting(target?.reviewer, source.reviewer),
    toolSide: mergeUsageAccounting(target?.toolSide, source.toolSide),
    subagents: mergeUsageAccounting(target?.subagents, source.subagents),
  };
};

const applyUsageAccountingToTotals = (
  target: CostUsageSummary["totals"],
  source: SessionUsageAccounting | undefined,
) => {
  if (!source) {
    return;
  }
  target.input += source.input;
  target.output += source.output;
  target.cacheRead += source.cacheRead;
  target.cacheWrite += source.cacheWrite;
  target.totalTokens += source.totalTokens;
  target.totalCost += source.totalCost;
  target.inputCost += source.inputCost;
  target.outputCost += source.outputCost;
  target.cacheReadCost += source.cacheReadCost;
  target.cacheWriteCost += source.cacheWriteCost;
};

const applyHiddenUsageToTotals = (
  target: CostUsageSummary["totals"],
  hiddenUsage: SessionHiddenUsage | undefined,
) => {
  applyUsageAccountingToTotals(target, hiddenUsage?.reviewer);
  applyUsageAccountingToTotals(target, hiddenUsage?.toolSide);
  applyUsageAccountingToTotals(target, hiddenUsage?.subagents);
};

const applyHiddenUsageToSessionSummary = (
  usage: NonNullable<SessionUsageEntry["usage"]> | null,
  hiddenUsage: SessionHiddenUsage | undefined,
): SessionUsageEntry["usage"] => {
  if (!usage && !hiddenUsage) {
    return null;
  }
  const next = usage ? { ...usage } : { ...emptyTotals() };
  applyHiddenUsageToTotals(next, hiddenUsage);
  return next;
};

function buildStoreBySessionId(
  store: Record<string, SessionEntry>,
): Map<string, { key: string; entry: SessionEntry }> {
  const storeBySessionId = new Map<string, { key: string; entry: SessionEntry }>();
  for (const [key, entry] of Object.entries(store)) {
    if (entry?.sessionId) {
      storeBySessionId.set(entry.sessionId, { key, entry });
    }
  }
  return storeBySessionId;
}

async function discoverAllSessionsForUsage(params: {
  config: ReturnType<typeof loadConfig>;
  startMs: number;
  endMs: number;
}): Promise<DiscoveredSessionWithAgent[]> {
  const agents = buildAssistantRoster(params.config).agents;
  const results = await Promise.all(
    agents.map(async (agent) => {
      const sessions = await discoverAllSessions({
        agentId: agent.id,
        startMs: params.startMs,
        endMs: params.endMs,
      });
      return sessions.map((session) => ({ ...session, agentId: agent.id }));
    }),
  );
  return results.flat().toSorted((a, b) => b.mtime - a.mtime);
}

function resolveSessionUsageFile(key: string): ResolvedSessionUsageFile {
  const config = loadConfig();
  const { entry, storePath } = loadSessionEntry(key);
  const parsed = parseAgentSessionKey(key);
  const agentId = parsed?.agentId;
  const rawSessionId = parsed?.rest ?? key;
  const sessionId = entry?.sessionId ?? rawSessionId;
  let sessionFile: string;
  try {
    const pathOpts = resolveSessionFilePathOptions({ storePath, agentId });
    sessionFile = resolveSessionFilePath(sessionId, entry, pathOpts);
  } catch {
    throw new Error(`Invalid session key: ${key}`);
  }
  return { config, entry, agentId, sessionId, sessionFile };
}

async function buildMergedEntriesForSessionsUsage(params: {
  config: ReturnType<typeof loadConfig>;
  startMs: number;
  endMs: number;
  specificKey: string | null;
}): Promise<MergedSessionUsageEntry[]> {
  const { storePath, store } = loadCombinedSessionStoreForGateway(params.config);
  const mergedEntries: MergedSessionUsageEntry[] = [];

  if (params.specificKey) {
    const parsed = parseAgentSessionKey(params.specificKey);
    const agentIdFromKey = parsed?.agentId;
    const keyRest = parsed?.rest ?? params.specificKey;
    const storeBySessionId = buildStoreBySessionId(store);
    const storeMatch = store[params.specificKey]
      ? { key: params.specificKey, entry: store[params.specificKey] }
      : null;
    const storeByIdMatch = storeBySessionId.get(keyRest) ?? null;
    const resolvedStoreKey = storeMatch?.key ?? storeByIdMatch?.key ?? params.specificKey;
    const storeEntry = storeMatch?.entry ?? storeByIdMatch?.entry;
    const sessionId = storeEntry?.sessionId ?? keyRest;

    let sessionFile: string;
    try {
      const pathOpts = resolveSessionFilePathOptions({
        storePath: storePath !== "(multiple)" ? storePath : undefined,
        agentId: agentIdFromKey,
      });
      sessionFile = resolveSessionFilePath(sessionId, storeEntry, pathOpts);
    } catch {
      throw new Error(`Invalid session reference: ${params.specificKey}`);
    }

    try {
      const stats = fs.statSync(sessionFile);
      if (stats.isFile()) {
        mergedEntries.push({
          key: resolvedStoreKey,
          sessionId,
          sessionFile,
          label: storeEntry?.label,
          updatedAt: storeEntry?.updatedAt ?? stats.mtimeMs,
          storeEntry,
        });
      }
    } catch {
      // No transcript file -> no rows for this key.
    }

    return mergedEntries;
  }

  const discoveredSessions = await discoverAllSessionsForUsage({
    config: params.config,
    startMs: params.startMs,
    endMs: params.endMs,
  });
  const storeBySessionId = buildStoreBySessionId(store);

  for (const discovered of discoveredSessions) {
    const storeMatch = storeBySessionId.get(discovered.sessionId);
    if (storeMatch) {
      mergedEntries.push({
        key: storeMatch.key,
        sessionId: discovered.sessionId,
        sessionFile: discovered.sessionFile,
        label: storeMatch.entry.label,
        updatedAt: storeMatch.entry.updatedAt ?? discovered.mtime,
        storeEntry: storeMatch.entry,
      });
      continue;
    }
    mergedEntries.push({
      key: `agent:${discovered.agentId}:${discovered.sessionId}`,
      sessionId: discovered.sessionId,
      sessionFile: discovered.sessionFile,
      label: undefined,
      updatedAt: discovered.mtime,
      firstUserMessage: discovered.firstUserMessage,
    });
  }

  mergedEntries.sort((a, b) => b.updatedAt - a.updatedAt);
  return mergedEntries;
}

export async function buildSessionsUsage(params: SessionsUsageParams): Promise<SessionsUsageResult> {
  const config = loadConfig();
  const { startMs, endMs } = parseDateRange({
    startDate: params.startDate,
    endDate: params.endDate,
    mode: params.mode,
    utcOffset: params.utcOffset,
  });
  const limit =
    typeof params.limit === "number" && Number.isFinite(params.limit) ? params.limit : 50;
  const includeContextWeight = params.includeContextWeight ?? false;
  const specificKey = typeof params.key === "string" ? params.key.trim() : null;
  const mergedEntries = await buildMergedEntriesForSessionsUsage({
    config,
    startMs,
    endMs,
    specificKey,
  });
  const limitedEntries = mergedEntries.slice(0, limit);
  const now = Date.now();

  const sessions: SessionUsageEntry[] = [];
  const aggregateTotals = emptyTotals();
  let aggregateHiddenUsage: SessionHiddenUsage | undefined;
  const aggregateMessages: SessionMessageCounts = {
    total: 0,
    user: 0,
    assistant: 0,
    toolCalls: 0,
    toolResults: 0,
    errors: 0,
  };
  const toolAggregateMap = new Map<string, number>();
  const byModelMap = new Map<string, SessionModelUsage>();
  const byProviderMap = new Map<string, SessionModelUsage>();
  const byAgentMap = new Map<string, CostUsageSummary["totals"]>();
  const byChannelMap = new Map<string, CostUsageSummary["totals"]>();
  const dailyAggregateMap = new Map<
    string,
    { date: string; tokens: number; cost: number; messages: number; toolCalls: number; errors: number }
  >();
  const latencyTotals = {
    count: 0,
    sum: 0,
    min: Number.POSITIVE_INFINITY,
    max: 0,
    p95Max: 0,
  };
  const dailyLatencyMap = new Map<
    string,
    { date: string; count: number; sum: number; min: number; max: number; p95Max: number }
  >();
  const modelDailyMap = new Map<string, SessionDailyModelUsage>();

  for (const merged of mergedEntries) {
    const agentId = parseAgentSessionKey(merged.key)?.agentId;
    const hiddenUsage = merged.storeEntry?.hiddenUsage;
    const usage = await loadSessionCostSummary({
      sessionId: merged.sessionId,
      sessionEntry: merged.storeEntry,
      sessionFile: merged.sessionFile,
      config,
      agentId,
      startMs,
      endMs,
    });

    if (usage) {
      mergeTotals(aggregateTotals, usage);

      if (usage.messageCounts) {
        aggregateMessages.total += usage.messageCounts.total;
        aggregateMessages.user += usage.messageCounts.user;
        aggregateMessages.assistant += usage.messageCounts.assistant;
        aggregateMessages.toolCalls += usage.messageCounts.toolCalls;
        aggregateMessages.toolResults += usage.messageCounts.toolResults;
        aggregateMessages.errors += usage.messageCounts.errors;
      }

      if (usage.toolUsage) {
        for (const tool of usage.toolUsage.tools) {
          toolAggregateMap.set(tool.name, (toolAggregateMap.get(tool.name) ?? 0) + tool.count);
        }
      }

      if (usage.modelUsage) {
        for (const entry of usage.modelUsage) {
          const modelKey = `${entry.provider ?? "unknown"}::${entry.model ?? "unknown"}`;
          const modelExisting =
            byModelMap.get(modelKey) ??
            ({
              provider: entry.provider,
              model: entry.model,
              count: 0,
              totals: emptyTotals(),
            } as SessionModelUsage);
          modelExisting.count += entry.count;
          mergeTotals(modelExisting.totals, entry.totals);
          byModelMap.set(modelKey, modelExisting);

          const providerKey = entry.provider ?? "unknown";
          const providerExisting =
            byProviderMap.get(providerKey) ??
            ({
              provider: entry.provider,
              model: undefined,
              count: 0,
              totals: emptyTotals(),
            } as SessionModelUsage);
          providerExisting.count += entry.count;
          mergeTotals(providerExisting.totals, entry.totals);
          byProviderMap.set(providerKey, providerExisting);
        }
      }

      mergeUsageLatency(latencyTotals, usage.latency);
      mergeUsageDailyLatency(dailyLatencyMap, usage.dailyLatency);

      if (usage.dailyModelUsage) {
        for (const entry of usage.dailyModelUsage) {
          const key = `${entry.date}::${entry.provider ?? "unknown"}::${entry.model ?? "unknown"}`;
          const existing =
            modelDailyMap.get(key) ??
            ({
              date: entry.date,
              provider: entry.provider,
              model: entry.model,
              tokens: 0,
              cost: 0,
              count: 0,
            } as SessionDailyModelUsage);
          existing.tokens += entry.tokens;
          existing.cost += entry.cost;
          existing.count += entry.count;
          modelDailyMap.set(key, existing);
        }
      }

      const channel = merged.storeEntry?.channel ?? merged.storeEntry?.origin?.provider;
      if (agentId) {
        const agentTotals = byAgentMap.get(agentId) ?? emptyTotals();
        mergeTotals(agentTotals, usage);
        applyHiddenUsageToTotals(agentTotals, hiddenUsage);
        byAgentMap.set(agentId, agentTotals);
      }
      if (channel) {
        const channelTotals = byChannelMap.get(channel) ?? emptyTotals();
        mergeTotals(channelTotals, usage);
        applyHiddenUsageToTotals(channelTotals, hiddenUsage);
        byChannelMap.set(channel, channelTotals);
      }

      if (usage.dailyBreakdown) {
        for (const day of usage.dailyBreakdown) {
          const daily = dailyAggregateMap.get(day.date) ?? {
            date: day.date,
            tokens: 0,
            cost: 0,
            messages: 0,
            toolCalls: 0,
            errors: 0,
          };
          daily.tokens += day.tokens;
          daily.cost += day.cost;
          dailyAggregateMap.set(day.date, daily);
        }
      }

      if (usage.dailyMessageCounts) {
        for (const day of usage.dailyMessageCounts) {
          const daily = dailyAggregateMap.get(day.date) ?? {
            date: day.date,
            tokens: 0,
            cost: 0,
            messages: 0,
            toolCalls: 0,
            errors: 0,
          };
          daily.messages += day.total;
          daily.toolCalls += day.toolCalls;
          daily.errors += day.errors;
          dailyAggregateMap.set(day.date, daily);
        }
      }
    }
    applyHiddenUsageToTotals(aggregateTotals, hiddenUsage);
    aggregateHiddenUsage = mergeHiddenUsage(aggregateHiddenUsage, hiddenUsage);

    const channel = merged.storeEntry?.channel ?? merged.storeEntry?.origin?.provider;
    const chatType = merged.storeEntry?.chatType ?? merged.storeEntry?.origin?.chatType;
    if (sessions.length < limit) {
      sessions.push({
      key: merged.key,
      label: merged.label,
      sessionId: merged.sessionId,
      updatedAt: merged.updatedAt,
      agentId,
      channel,
      chatType,
      origin: merged.storeEntry?.origin,
      modelOverride: merged.storeEntry?.modelOverride,
      providerOverride: merged.storeEntry?.providerOverride,
      modelProvider: merged.storeEntry?.modelProvider,
      model: merged.storeEntry?.model,
      usage: applyHiddenUsageToSessionSummary(usage, hiddenUsage),
      hiddenUsage,
      contextWeight: includeContextWeight
        ? (merged.storeEntry?.systemPromptReport ?? null)
        : undefined,
      });
    }
  }

  const formatDateStr = (ms: number) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  };

  const tail = buildUsageAggregateTail({
    byChannelMap,
    latencyTotals,
    dailyLatencyMap,
    modelDailyMap,
    dailyMap: dailyAggregateMap,
  });

  const aggregates: SessionsUsageAggregates = {
    messages: aggregateMessages,
    tools: {
      totalCalls: Array.from(toolAggregateMap.values()).reduce((sum, count) => sum + count, 0),
      uniqueTools: toolAggregateMap.size,
      tools: Array.from(toolAggregateMap.entries())
        .map(([name, count]) => ({ name, count }))
        .toSorted((a, b) => b.count - a.count),
    },
    byModel: Array.from(byModelMap.values()).toSorted((a, b) => {
      const costDiff = b.totals.totalCost - a.totals.totalCost;
      if (costDiff !== 0) {
        return costDiff;
      }
      return b.totals.totalTokens - a.totals.totalTokens;
    }),
    byProvider: Array.from(byProviderMap.values()).toSorted((a, b) => {
      const costDiff = b.totals.totalCost - a.totals.totalCost;
      if (costDiff !== 0) {
        return costDiff;
      }
      return b.totals.totalTokens - a.totals.totalTokens;
    }),
    byAgent: Array.from(byAgentMap.entries())
      .map(([id, totals]) => ({ agentId: id, totals }))
      .toSorted((a, b) => b.totals.totalCost - a.totals.totalCost),
    ...tail,
  };

  return {
    updatedAt: now,
    startDate: formatDateStr(startMs),
    endDate: formatDateStr(endMs),
    sessions,
    totals: aggregateTotals,
    hiddenUsage: aggregateHiddenUsage,
    aggregates,
  };
}

export async function buildSessionsUsageTimeseries(params: { key: string }) {
  const resolved = resolveSessionUsageFile(params.key);
  return await loadSessionUsageTimeSeries({
    sessionId: resolved.sessionId,
    sessionEntry: resolved.entry,
    sessionFile: resolved.sessionFile,
    config: resolved.config,
    agentId: resolved.agentId,
    maxPoints: 200,
  });
}

export async function buildSessionsUsageLogs(params: { key: string; limit?: number }) {
  const resolved = resolveSessionUsageFile(params.key);
  const limit =
    typeof params.limit === "number" && Number.isFinite(params.limit)
      ? Math.min(params.limit, 1000)
      : 200;
  return await loadSessionLogs({
    sessionId: resolved.sessionId,
    sessionEntry: resolved.entry,
    sessionFile: resolved.sessionFile,
    config: resolved.config,
    agentId: resolved.agentId,
    limit,
  });
}

export const __test = {
  discoverAllSessionsForUsage,
  buildStoreBySessionId,
  resolveSessionUsageFile,
};
