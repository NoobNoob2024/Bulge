import { describe, expect, it } from "vitest";
import type { AgentMessage } from "@mariozechner/pi-agent-core";
import {
  adaptContextFileSource,
  adaptGroupHistorySource,
  adaptMemorySource,
  adaptPersonaSnapshotSource,
  adaptSessionTurnsSource,
  adaptToolResultBudgetSource,
  adaptToolResultReplaySource,
} from "./source-adapters.js";

describe("context kernel source adapters", () => {
  it("adapts session turns and tool result replay through one function boundary", () => {
    const messages = [
      { role: "user", content: "u1", timestamp: 1 },
      { role: "assistant", content: [{ type: "text", text: "a1" }], timestamp: 2 },
      { role: "toolResult", content: [{ type: "text", text: "x".repeat(500_000) }], timestamp: 3 },
    ] as AgentMessage[];
    const sessionTurns = adaptSessionTurnsSource({
      messages,
      turnLimit: 5,
      contextBudgetPlan: {
        contextWindowTokens: 100_000,
        historyTokenBudget: 50_000,
        historyCharBudget: 200_000,
        memoryTokenBudget: 25_000,
        memoryCharBudget: 100_000,
        toolResultTokenBudget: 16_666,
        toolResultMaxChars: 66_664,
        charsPerToken: 4,
        compactionTriggerInput: {
          thresholdTokens: 70_000,
          reserveTokensFloor: 20_000,
          softThresholdTokens: 10_000,
        },
      },
    });
    const replay = adaptToolResultReplaySource({ messages: sessionTurns.messages });
    const budget = adaptToolResultBudgetSource({
      messages: replay.messages,
      contextBudgetPlan: {
        contextWindowTokens: 100_000,
        historyTokenBudget: 50_000,
        historyCharBudget: 200_000,
        memoryTokenBudget: 25_000,
        memoryCharBudget: 100_000,
        toolResultTokenBudget: 16_666,
        toolResultMaxChars: 66_664,
        charsPerToken: 4,
        compactionTriggerInput: {
          thresholdTokens: 70_000,
          reserveTokensFloor: 20_000,
          softThresholdTokens: 10_000,
        },
      },
    });

    expect(sessionTurns.receipt.kind).toBe("session_history");
    expect(replay.receipt.kind).toBe("tool_result_replay");
    expect(budget.receipt.kind).toBe("tool_result_budget");
  });

  it("adapts persona, memory, and group history sources", () => {
    const persona = adaptPersonaSnapshotSource({
      path: "AGENTS.md",
      content: "You are Bulge.",
    });
    const memory = adaptMemorySource({ systemPromptAddition: "memory summary" });
    const history = adaptGroupHistorySource({
      entries: [{ sender: "u", body: "hello" }, { sender: "a", body: "world" }],
      currentMessage: "now",
      formatEntry: (entry) => `${entry.sender}: ${entry.body}`,
    });

    expect(persona.text).toContain("persona snapshot");
    expect(memory.text).toBe("memory summary");
    expect(history.text).toContain("[Chat messages since your last reply - for context]");
  });

  it("adapts context files through one policy owner", () => {
    const personaFile = adaptContextFileSource({
      path: "AGENTS.md",
      content: "You are Bulge.\nLine 2\nLine 3",
    });
    const regularFile = adaptContextFileSource({
      path: "docs/ARCHITECTURE.md",
      content: "Full architecture body",
    });

    expect(personaFile.heading).toBe("AGENTS.md (persona snapshot)");
    expect(personaFile.text).toContain("[persona snapshot from AGENTS.md]");
    expect(regularFile.heading).toBe("docs/ARCHITECTURE.md");
    expect(regularFile.text).toBe("Full architecture body");
    expect(regularFile.receipt).toEqual(
      expect.objectContaining({
        mode: "full",
        reason: "within_budget",
      }),
    );
  });

  it("truncates memory additions against the shared kernel budget", () => {
    const memory = adaptMemorySource({
      systemPromptAddition: "m".repeat(120),
      contextBudgetPlan: {
        contextWindowTokens: 100,
        charsPerToken: 4,
        historyTokenBudget: 25,
        historyCharBudget: 100,
        memoryTokenBudget: 10,
        memoryCharBudget: 40,
        toolResultTokenBudget: 30,
        toolResultMaxChars: 120,
        compactionTriggerInput: {
          thresholdTokens: 70,
          reserveTokensFloor: 20,
          softThresholdTokens: 10,
        },
      },
    });

    expect(memory.text?.length).toBeLessThanOrEqual(40);
    expect(memory.text).toContain("[truncated for context budget]");
    expect(memory.receipt).toEqual(
      expect.objectContaining({
        mode: "truncated",
        reason: "budget_pressure",
        raw: expect.objectContaining({ chars: 120 }),
      }),
    );
  });
});
