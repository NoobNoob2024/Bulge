import { describe, expect, it, vi } from "vitest";
import {
  enqueueChatMessage,
  flushQueuedChatActions,
  isChatResetCommand,
  removeQueuedChatMessage,
  shouldQueueLocalChatCommand,
  type ChatQueueHost,
} from "./chat-queue.ts";

function createHost(): ChatQueueHost {
  return {
    connected: true,
    chatSending: false,
    chatRunId: null,
    chatQueue: [],
    lastError: null,
    sendQueuedChatMessage: vi.fn(async () => true),
    dispatchQueuedLocalCommand: vi.fn(async () => undefined),
  };
}

describe("chat queue", () => {
  it("detects reset commands and queueable local commands", () => {
    expect(isChatResetCommand("/new")).toBe(true);
    expect(isChatResetCommand("/reset later")).toBe(true);
    expect(isChatResetCommand("/workspace")).toBe(false);
    expect(shouldQueueLocalChatCommand("workspace")).toBe(true);
    expect(shouldQueueLocalChatCommand("focus")).toBe(false);
  });

  it("queues, dispatches, and removes queued items", async () => {
    const host = createHost();

    enqueueChatMessage(host, "/workspace", undefined, false, { name: "workspace", args: "" });
    enqueueChatMessage(host, "hello world");
    expect(host.chatQueue).toHaveLength(2);

    await flushQueuedChatActions(host);
    expect(host.dispatchQueuedLocalCommand).toHaveBeenCalledWith("workspace", "");
    expect(host.sendQueuedChatMessage).toHaveBeenCalledWith("hello world", {
      attachments: undefined,
      refreshSessions: undefined,
    });
    expect(host.chatQueue).toHaveLength(0);

    enqueueChatMessage(host, "leftover");
    const nextId = host.chatQueue[0]?.id;
    expect(host.chatQueue).toHaveLength(1);
    removeQueuedChatMessage(host, nextId);
    expect(host.chatQueue).toHaveLength(0);
  });
});
