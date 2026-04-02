import type { ChatModelOverride } from "../types.ts";
import { executeSlashCommand } from "./slash-command-executor.ts";

export type LocalChatCommandDispatchHost = {
  client: { request: (...args: unknown[]) => Promise<unknown> } | null;
  connected: boolean;
  sessionKey: string;
  chatMessages: unknown[];
  chatModelOverrides: Record<string, ChatModelOverride | null>;
  onSlashAction?: (action: string) => void;
  abortChat: () => Promise<void>;
  sendChatCommandMessage: (
    message: string,
    opts?: { refreshSessions?: boolean; previousDraft?: string; restoreDraft?: boolean },
  ) => Promise<void>;
  clearChatHistory: () => Promise<void>;
  refreshChatView: () => Promise<void>;
  scheduleChatScroll: () => void;
};

function injectCommandResult(host: LocalChatCommandDispatchHost, content: string) {
  host.chatMessages = [
    ...host.chatMessages,
    {
      role: "system",
      content,
      timestamp: Date.now(),
    },
  ];
}

export async function dispatchLocalChatCommand(
  host: LocalChatCommandDispatchHost,
  name: string,
  args: string,
  sendOpts?: { previousDraft?: string; restoreDraft?: boolean },
) {
  switch (name) {
    case "stop":
      await host.abortChat();
      return;
    case "new":
      await host.sendChatCommandMessage("/new", {
        refreshSessions: true,
        previousDraft: sendOpts?.previousDraft,
        restoreDraft: sendOpts?.restoreDraft,
      });
      return;
    case "reset":
      await host.sendChatCommandMessage("/reset", {
        refreshSessions: true,
        previousDraft: sendOpts?.previousDraft,
        restoreDraft: sendOpts?.restoreDraft,
      });
      return;
    case "clear":
      await host.clearChatHistory();
      return;
    case "focus":
      host.onSlashAction?.("toggle-focus");
      return;
    case "export":
      host.onSlashAction?.("export");
      return;
  }

  if (!host.client || !host.connected) {
    return;
  }

  const targetSessionKey = host.sessionKey;
  const result = await executeSlashCommand(host.client as never, targetSessionKey, name, args);

  if (result.content) {
    injectCommandResult(host, result.content);
  }

  if (result.sessionPatch && "modelOverride" in result.sessionPatch) {
    host.chatModelOverrides = {
      ...host.chatModelOverrides,
      [targetSessionKey]: result.sessionPatch.modelOverride ?? null,
    };
  }

  if (result.action === "refresh") {
    await host.refreshChatView();
  }

  host.scheduleChatScroll();
}
