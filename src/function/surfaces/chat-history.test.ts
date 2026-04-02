import { describe, expect, it, vi } from "vitest";

vi.mock("../../agents/agent-scope.js", () => ({
  resolveSessionAgentId: vi.fn().mockReturnValue("main"),
}));

vi.mock("../../agents/model-selection.js", () => ({
  resolveThinkingDefault: vi.fn().mockReturnValue("default"),
}));

vi.mock("./session-store.js", async () => {
  const actual = await vi.importActual<typeof import("./session-store.js")>(
    "./session-store.js",
  );
  return {
    ...actual,
    resolveSessionModelRef: vi.fn().mockReturnValue({ provider: "openai", model: "gpt-5.4" }),
  };
});

import { __test, buildChatHistoryPayload } from "./chat-history.js";

describe("chat-history surface helpers", () => {
  it("sanitizes assistant usage and strips non-assistant usage", () => {
    const res = __test.sanitizeChatHistoryMessage({
      role: "assistant",
      usage: { input: 10, totalTokens: 12, bad: "x", cost: { total: 0.5, bad: "y" } },
      cost: { total: 0.5, nope: "x" },
    });
    expect(res.message).toEqual({
      role: "assistant",
      usage: { input: 10, totalTokens: 12, cost: { total: 0.5 } },
      cost: { total: 0.5 },
    });

    const user = __test.sanitizeChatHistoryMessage({
      role: "user",
      usage: { input: 1 },
      cost: { total: 1 },
    });
    expect(user.message).toEqual({ role: "user" });
  });

  it("bounds oversized transcript content before returning payload", async () => {
    const payload = await buildChatHistoryPayload({
      sessionKey: "main",
      sessionId: "sess-main",
      cfg: { agents: { defaults: { verboseDefault: "normal" } } } as never,
      entry: {},
      rawMessages: [
        {
          role: "assistant",
          timestamp: Date.now(),
          content: [{ type: "text", text: "ok" }],
        },
        {
          role: "assistant",
          timestamp: Date.now(),
          content: [{ type: "text", text: "x".repeat(150_000) }],
        },
      ],
      limit: 100,
      loadGatewayModelCatalog: async () => [],
      logGateway: { debug: vi.fn() } as never,
    });

    expect(Array.isArray(payload.messages)).toBe(true);
    const serialized = JSON.stringify(payload.messages);
    expect(serialized.length).toBeLessThan(50_000);
    expect(serialized).toContain("...(truncated)...");
  });
});
