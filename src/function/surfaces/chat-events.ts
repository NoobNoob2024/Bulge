import { stripEnvelopeFromMessage } from "../../gateway/chat-sanitize.js";
import { stripInlineDirectiveTagsFromMessageForDisplay } from "../../utils/directive-tags.js";
import type { ChatSendSideResult } from "./chat-send-outcome.js";

export function nextChatSurfaceSeq(agentRunSeq: Map<string, number>, runId: string) {
  const next = (agentRunSeq.get(runId) ?? 0) + 1;
  agentRunSeq.set(runId, next);
  return next;
}

export function buildChatFinalPayload(params: {
  runId: string;
  sessionKey: string;
  seq: number;
  message?: Record<string, unknown>;
}) {
  const strippedEnvelopeMessage = stripEnvelopeFromMessage(params.message) as
    | Record<string, unknown>
    | undefined;
  return {
    runId: params.runId,
    sessionKey: params.sessionKey,
    seq: params.seq,
    state: "final" as const,
    message: stripInlineDirectiveTagsFromMessageForDisplay(strippedEnvelopeMessage),
  };
}

export function buildChatSideResultPayload(params: ChatSendSideResult & { seq: number }) {
  return {
    ...params,
    seq: params.seq,
  };
}

export function buildChatErrorPayload(params: {
  runId: string;
  sessionKey: string;
  seq: number;
  errorMessage?: string;
}) {
  return {
    runId: params.runId,
    sessionKey: params.sessionKey,
    seq: params.seq,
    state: "error" as const,
    errorMessage: params.errorMessage,
  };
}

