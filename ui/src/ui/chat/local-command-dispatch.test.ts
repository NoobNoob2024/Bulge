import { describe, expect, it, vi } from "vitest";
import {
  dispatchLocalChatCommand,
  type LocalChatCommandDispatchHost,
} from "./local-command-dispatch.ts";

function createHost(): LocalChatCommandDispatchHost {
  return {
    client: null,
    connected: true,
    sessionKey: "main",
    chatMessages: [],
    chatModelOverrides: {},
    abortChat: vi.fn(async () => undefined),
    sendChatCommandMessage: vi.fn(async () => undefined),
    clearChatHistory: vi.fn(async () => undefined),
    refreshChatView: vi.fn(async () => undefined),
    scheduleChatScroll: vi.fn(),
    onSlashAction: vi.fn(),
  };
}

describe("dispatchLocalChatCommand", () => {
  it("routes focus/export through app-level slash actions", async () => {
    const host = createHost();

    await dispatchLocalChatCommand(host, "focus", "");
    await dispatchLocalChatCommand(host, "export", "");

    expect(host.onSlashAction).toHaveBeenNthCalledWith(1, "toggle-focus");
    expect(host.onSlashAction).toHaveBeenNthCalledWith(2, "export");
  });

  it("routes reset/new through chat command send path", async () => {
    const host = createHost();

    await dispatchLocalChatCommand(host, "new", "", {
      previousDraft: "draft",
      restoreDraft: true,
    });
    await dispatchLocalChatCommand(host, "reset", "");

    expect(host.sendChatCommandMessage).toHaveBeenNthCalledWith(1, "/new", {
      refreshSessions: true,
      previousDraft: "draft",
      restoreDraft: true,
    });
    expect(host.sendChatCommandMessage).toHaveBeenNthCalledWith(2, "/reset", {
      refreshSessions: true,
      previousDraft: undefined,
      restoreDraft: undefined,
    });
  });
});
