import type { ChatAttachment, ChatQueueItem } from "../ui-types.ts";
import { generateUUID } from "../uuid.ts";

export type ChatQueueHost = {
  connected: boolean;
  chatSending: boolean;
  chatRunId: string | null;
  chatQueue: ChatQueueItem[];
  lastError?: string | null;
  sendQueuedChatMessage: (
    message: string,
    opts?: { attachments?: ChatAttachment[]; refreshSessions?: boolean },
  ) => Promise<boolean>;
  dispatchQueuedLocalCommand: (name: string, args: string) => Promise<void>;
};

export function isChatResetCommand(text: string) {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  const normalized = trimmed.toLowerCase();
  if (normalized === "/new" || normalized === "/reset") {
    return true;
  }
  return normalized.startsWith("/new ") || normalized.startsWith("/reset ");
}

export function shouldQueueLocalChatCommand(name: string) {
  return !["stop", "focus", "export"].includes(name);
}

export function enqueueChatMessage(
  host: Pick<ChatQueueHost, "chatQueue">,
  text: string,
  attachments?: ChatAttachment[],
  refreshSessions?: boolean,
  localCommand?: { args: string; name: string },
) {
  const trimmed = text.trim();
  const hasAttachments = Boolean(attachments && attachments.length > 0);
  if (!trimmed && !hasAttachments) {
    return;
  }
  host.chatQueue = [
    ...host.chatQueue,
    {
      id: generateUUID(),
      text: trimmed,
      createdAt: Date.now(),
      attachments: hasAttachments ? attachments?.map((att) => ({ ...att })) : undefined,
      refreshSessions,
      localCommandArgs: localCommand?.args,
      localCommandName: localCommand?.name,
    },
  ];
}

export async function flushQueuedChatActions(host: ChatQueueHost) {
  if (!host.connected || host.chatSending || Boolean(host.chatRunId)) {
    return;
  }
  const [next, ...rest] = host.chatQueue;
  if (!next) {
    return;
  }
  host.chatQueue = rest;
  let ok = false;
  try {
    if (next.localCommandName) {
      await host.dispatchQueuedLocalCommand(next.localCommandName, next.localCommandArgs ?? "");
      ok = true;
    } else {
      ok = await host.sendQueuedChatMessage(next.text, {
        attachments: next.attachments,
        refreshSessions: next.refreshSessions,
      });
    }
  } catch (err) {
    host.lastError = String(err);
  }
  if (!ok) {
    host.chatQueue = [next, ...host.chatQueue];
  } else if (host.chatQueue.length > 0) {
    void flushQueuedChatActions(host);
  }
}

export function removeQueuedChatMessage(host: Pick<ChatQueueHost, "chatQueue">, id: string) {
  host.chatQueue = host.chatQueue.filter((item) => item.id !== id);
}
