import { describe, expect, it } from "vitest";
import { resolveContextBudgetPlan } from "./budget.js";

describe("context kernel budget plan", () => {
  it("derives shared history, tool-result, and memory thresholds from one context window", () => {
    const plan = resolveContextBudgetPlan({
      contextWindowTokens: 200_000,
      reserveTokensFloor: 20_000,
      softThresholdTokens: 10_000,
    });

    expect(plan).toEqual({
      contextWindowTokens: 200_000,
      charsPerToken: 4,
      historyTokenBudget: 50_000,
      historyCharBudget: 200_000,
      memoryTokenBudget: 30_000,
      memoryCharBudget: 120_000,
      toolResultTokenBudget: 60_000,
      toolResultMaxChars: 240_000,
      compactionTriggerInput: {
        thresholdTokens: 170_000,
        reserveTokensFloor: 20_000,
        softThresholdTokens: 10_000,
      },
    });
  });
});
