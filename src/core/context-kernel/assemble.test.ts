import { describe, expect, it } from "vitest";
import type { AgentMessage } from "@mariozechner/pi-agent-core";
import { assembleContextMessages } from "./assemble.js";

function user(content: string): AgentMessage {
  return { role: "user", content } as AgentMessage;
}

function assistantText(text: string): AgentMessage {
  return { role: "assistant", content: [{ type: "text", text }] } as AgentMessage;
}

function toolResult(text: string): AgentMessage {
  return { role: "toolResult", content: [{ type: "text", text }] } as AgentMessage;
}

describe("assembleContextMessages", () => {
  it("limits history and records the truncation receipt", async () => {
    const messages = [user("u1"), assistantText("a1"), user("u2"), assistantText("a2")];

    const result = await assembleContextMessages({
      sessionId: "session-1",
      messages,
      turnLimit: 1,
      repairToolUseResultPairing: false,
    });

    expect(result.messages).toHaveLength(2);
    expect(result.messages[0].role).toBe("user");
    expect(result.sources.find((source) => source.kind === "session_history")).toEqual(
      expect.objectContaining({
        mode: "truncated",
        reason: "budget_pressure",
        raw: expect.objectContaining({ items: 4 }),
        kept: expect.objectContaining({ items: 2 }),
      }),
    );
  });

  it("summarizes settled tool results and records replay hygiene", async () => {
    const messages = [
      user("show logs"),
      assistantText("calling tool"),
      toolResult("x".repeat(600)),
      assistantText("done"),
    ];

    const result = await assembleContextMessages({
      sessionId: "session-1",
      messages,
      repairToolUseResultPairing: false,
    });

    const replayReceipt = result.sources.find((source) => source.kind === "tool_result_replay");
    expect(replayReceipt).toEqual(
      expect.objectContaining({
        mode: "summary",
        reason: "replay_hygiene",
      }),
    );
    const replayedToolResult = result.messages.find((message) => message.role === "toolResult");
    expect(JSON.stringify(replayedToolResult)).toContain("tool result replay summary");
  });

  it("records context-engine additions as first-class receipt data", async () => {
    const result = await assembleContextMessages({
      sessionId: "session-1",
      sessionKey: "agent:main:test",
      messages: [user("hi"), assistantText("hello")],
      repairToolUseResultPairing: false,
      contextEngine: {
        info: { id: "test", name: "Test Engine" },
        ingest: async () => ({ ingested: false }),
        compact: async () => ({ ok: true, compacted: false }),
        assemble: async ({ messages }) => ({
          messages: messages.slice(-1),
          estimatedTokens: 42,
          systemPromptAddition: "memory summary",
        }),
      },
    });

    expect(result.messages).toHaveLength(1);
    expect(result.estimatedTokens).toBe(42);
    expect(result.systemPromptAddition).toBe("memory summary");
    expect(result.sources.find((source) => source.kind === "context_engine_messages")).toEqual(
      expect.objectContaining({
        mode: "summary",
        reason: "context_engine_assemble",
      }),
    );
    expect(result.sources.find((source) => source.kind === "system_prompt_addition")).toEqual(
      expect.objectContaining({
        mode: "summary",
        reason: "context_engine_assemble",
        kept: expect.objectContaining({ chars: 14 }),
      }),
    );
  });

  it("applies the shared memory budget to context-engine additions", async () => {
    const result = await assembleContextMessages({
      sessionId: "session-1",
      messages: [user("hi"), assistantText("hello")],
      repairToolUseResultPairing: false,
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
      contextEngine: {
        info: { id: "test", name: "Test Engine" },
        ingest: async () => ({ ingested: false }),
        compact: async () => ({ ok: true, compacted: false }),
        assemble: async ({ messages }) => ({
          messages,
          estimatedTokens: 42,
          systemPromptAddition: "m".repeat(120),
        }),
      },
    });

    expect(result.systemPromptAddition?.length).toBeLessThanOrEqual(40);
    expect(result.systemPromptAddition).toContain("[truncated for context budget]");
    expect(result.sources.find((source) => source.kind === "system_prompt_addition")).toEqual(
      expect.objectContaining({
        mode: "truncated",
        reason: "budget_pressure",
        raw: expect.objectContaining({ chars: 120 }),
      }),
    );
  });
});
