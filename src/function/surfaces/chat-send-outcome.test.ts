import { describe, expect, it, vi } from "vitest";
import { buildChatSendNonStreamingOutcome } from "./chat-send-outcome.js";

describe("buildChatSendNonStreamingOutcome", () => {
  it("builds btw side result when btw replies are present", () => {
    const appendFinalReply = vi.fn();
    const outcome = buildChatSendNonStreamingOutcome({
      deliveredReplies: [
        {
          kind: "block",
          payload: { text: "first", btw: { question: "q?" } },
        },
        {
          kind: "final",
          payload: { text: "second", btw: { question: "q?" }, isError: true },
        },
      ],
      runId: "run-1",
      sessionKey: "main",
      appendFinalReply,
      logWarn: vi.fn(),
      now: 123,
    });

    expect(outcome).toEqual({
      mode: "btw",
      sideResult: {
        kind: "btw",
        runId: "run-1",
        sessionKey: "main",
        question: "q?",
        text: "first\n\nsecond",
        isError: true,
        ts: 123,
      },
    });
    expect(appendFinalReply).not.toHaveBeenCalled();
  });

  it("appends final reply and returns transcript message", () => {
    const appendFinalReply = vi.fn(() => ({
      ok: true as const,
      message: { role: "assistant", content: [{ type: "text", text: "done" }] },
    }));

    const outcome = buildChatSendNonStreamingOutcome({
      deliveredReplies: [{ kind: "final", payload: { text: "done" } }],
      runId: "run-2",
      sessionKey: "main",
      appendFinalReply,
      logWarn: vi.fn(),
      now: 321,
    });

    expect(appendFinalReply).toHaveBeenCalledWith("done");
    expect(outcome).toEqual({
      mode: "final",
      message: { role: "assistant", content: [{ type: "text", text: "done" }] },
    });
  });

  it("falls back to synthetic final message when transcript append fails", () => {
    const logWarn = vi.fn();
    const outcome = buildChatSendNonStreamingOutcome({
      deliveredReplies: [{ kind: "final", payload: { text: "done" } }],
      runId: "run-3",
      sessionKey: "main",
      appendFinalReply: () => ({ ok: false, error: "disk full" }),
      logWarn,
      now: 555,
    });

    expect(logWarn).toHaveBeenCalledWith("webchat transcript append failed: disk full");
    expect(outcome).toEqual({
      mode: "final",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "done" }],
        timestamp: 555,
        stopReason: "stop",
        usage: { input: 0, output: 0, totalTokens: 0 },
      },
    });
  });
});

