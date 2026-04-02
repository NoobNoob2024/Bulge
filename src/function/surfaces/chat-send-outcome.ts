import type { ReplyPayload } from "../../auto-reply/types.js";
import type { ChatTranscriptAppendResult } from "./chat-transcript.js";

export type DeliveredChatReply = {
  payload: ReplyPayload;
  kind: "block" | "final";
};

export type ChatSendSideResult = {
  kind: "btw";
  runId: string;
  sessionKey: string;
  question: string;
  text: string;
  isError?: boolean;
  ts: number;
};

export type ChatSendNonStreamingOutcome =
  | {
      mode: "btw";
      sideResult: ChatSendSideResult;
    }
  | {
      mode: "final";
      message?: Record<string, unknown>;
    };

function isBtwReplyPayload(payload: ReplyPayload | undefined): payload is ReplyPayload & {
  btw: { question: string };
  text: string;
} {
  return (
    typeof payload?.btw?.question === "string" &&
    payload.btw.question.trim().length > 0 &&
    typeof payload.text === "string" &&
    payload.text.trim().length > 0
  );
}

function buildFallbackAssistantMessage(text: string, now: number): Record<string, unknown> {
  return {
    role: "assistant",
    content: [{ type: "text", text }],
    timestamp: now,
    stopReason: "stop",
    usage: { input: 0, output: 0, totalTokens: 0 },
  };
}

export function buildChatSendNonStreamingOutcome(params: {
  deliveredReplies: DeliveredChatReply[];
  runId: string;
  sessionKey: string;
  appendFinalReply: (text: string) => ChatTranscriptAppendResult;
  logWarn: (message: string) => void;
  now?: number;
}): ChatSendNonStreamingOutcome {
  const now = params.now ?? Date.now();
  const btwReplies = params.deliveredReplies.map((entry) => entry.payload).filter(isBtwReplyPayload);
  const btwText = btwReplies
    .map((payload) => payload.text.trim())
    .filter(Boolean)
    .join("\n\n")
    .trim();

  if (btwReplies.length > 0 && btwText) {
    return {
      mode: "btw",
      sideResult: {
        kind: "btw",
        runId: params.runId,
        sessionKey: params.sessionKey,
        question: btwReplies[0].btw.question.trim(),
        text: btwText,
        isError: btwReplies.some((payload) => payload.isError),
        ts: now,
      },
    };
  }

  const combinedReply = params.deliveredReplies
    .filter((entry) => entry.kind === "final")
    .map((entry) => entry.payload)
    .map((part) => part.text?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n")
    .trim();

  if (!combinedReply) {
    return { mode: "final" };
  }

  const appended = params.appendFinalReply(combinedReply);
  if (appended.ok) {
    return {
      mode: "final",
      message: appended.message,
    };
  }

  params.logWarn(`webchat transcript append failed: ${appended.error ?? "unknown error"}`);
  return {
    mode: "final",
    message: buildFallbackAssistantMessage(combinedReply, now),
  };
}

