import { SessionManager } from "@mariozechner/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { guardSessionManager } from "./session-tool-result-guard-wrapper.js";

describe("guardSessionManager", () => {
  it("sanitizes leaked assistant reasoning wrappers before transcript persistence", () => {
    const sm = guardSessionManager(SessionManager.inMemory(), {
      agentId: "main",
      sessionKey: "main",
    });

    sm.appendMessage({
      role: "assistant",
      content: [
        {
          type: "text",
          text: "think\nThinking Process:\n1. Hidden\n<think>secret</think> <final>Visible answer</final>",
        },
      ],
      api: "openai-completions",
      provider: "openai",
      model: "gpt-5",
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: "stop",
      timestamp: Date.now(),
    });

    const persisted = sm.getEntries().find((entry) => entry.type === "message") as
      | { message?: { content?: Array<{ type?: string; text?: string }> } }
      | undefined;
    expect(persisted?.message?.content?.[0]?.text).toBe("Visible answer");
  });
});
