export const DEFAULT_CONTEXT_CHARS_PER_TOKEN = 4;
export const DEFAULT_HISTORY_CONTEXT_SHARE = 0.25;
export const DEFAULT_MEMORY_CONTEXT_SHARE = 0.15;
export const DEFAULT_TOOL_RESULT_CONTEXT_SHARE = 0.3;

export type ContextCompactionTriggerInput = {
  thresholdTokens: number;
  reserveTokensFloor: number;
  softThresholdTokens: number;
};

export type ContextBudgetPlan = {
  contextWindowTokens: number;
  charsPerToken: number;
  historyTokenBudget: number;
  historyCharBudget: number;
  memoryTokenBudget: number;
  memoryCharBudget: number;
  toolResultTokenBudget: number;
  toolResultMaxChars: number;
  compactionTriggerInput?: ContextCompactionTriggerInput;
};

const normalizePositiveFinite = (value: unknown): number | undefined => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value;
};

export function resolveContextBudgetPlan(params: {
  contextWindowTokens?: number;
  charsPerToken?: number;
  historyShare?: number;
  memoryShare?: number;
  toolResultShare?: number;
  reserveTokensFloor?: number;
  softThresholdTokens?: number;
}): ContextBudgetPlan | undefined {
  const contextWindowTokens = normalizePositiveFinite(params.contextWindowTokens);
  if (!contextWindowTokens) {
    return undefined;
  }

  const charsPerToken =
    normalizePositiveFinite(params.charsPerToken) ?? DEFAULT_CONTEXT_CHARS_PER_TOKEN;
  const historyShare = Math.min(
    0.9,
    Math.max(0.05, normalizePositiveFinite(params.historyShare) ?? DEFAULT_HISTORY_CONTEXT_SHARE),
  );
  const memoryShare = Math.min(
    0.9,
    Math.max(0.05, normalizePositiveFinite(params.memoryShare) ?? DEFAULT_MEMORY_CONTEXT_SHARE),
  );
  const toolResultShare = Math.min(
    0.9,
    Math.max(
      0.05,
      normalizePositiveFinite(params.toolResultShare) ?? DEFAULT_TOOL_RESULT_CONTEXT_SHARE,
    ),
  );

  const historyTokenBudget = Math.max(1, Math.floor(contextWindowTokens * historyShare));
  const memoryTokenBudget = Math.max(1, Math.floor(contextWindowTokens * memoryShare));
  const toolResultTokenBudget = Math.max(1, Math.floor(contextWindowTokens * toolResultShare));
  const reserveTokensFloor = Math.max(0, params.reserveTokensFloor ?? 0);
  const softThresholdTokens = Math.max(0, params.softThresholdTokens ?? 0);
  const compactionTriggerThresholdRaw =
    contextWindowTokens - reserveTokensFloor - softThresholdTokens;

  return {
    contextWindowTokens,
    charsPerToken,
    historyTokenBudget,
    historyCharBudget: historyTokenBudget * charsPerToken,
    memoryTokenBudget,
    memoryCharBudget: memoryTokenBudget * charsPerToken,
    toolResultTokenBudget,
    toolResultMaxChars: toolResultTokenBudget * charsPerToken,
    compactionTriggerInput:
      compactionTriggerThresholdRaw > 0
        ? {
            thresholdTokens: Math.floor(compactionTriggerThresholdRaw),
            reserveTokensFloor,
            softThresholdTokens,
          }
        : undefined,
  };
}
