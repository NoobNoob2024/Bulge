import type { SessionManager } from "@mariozechner/pi-coding-agent";
import { stripAssistantInternalScaffolding } from "../core/shared/text/assistant-visible-text.js";
import { getGlobalHookRunner } from "../gnu-auto/plugins/hook-runner-global.js";
import {
  applyInputProvenanceToUserMessage,
  type InputProvenance,
} from "../sessions/input-provenance.js";
import { installSessionToolResultGuard } from "./session-tool-result-guard.js";

export type GuardedSessionManager = SessionManager & {
  /** Flush any synthetic tool results for pending tool calls. Idempotent. */
  flushPendingToolResults?: () => void;
  /** Clear pending tool calls without persisting synthetic tool results. Idempotent. */
  clearPendingToolResults?: () => void;
};

function sanitizeAssistantTranscriptMessage(
  message: import("@mariozechner/pi-agent-core").AgentMessage,
): import("@mariozechner/pi-agent-core").AgentMessage {
  if ((message as { role?: unknown }).role !== "assistant") {
    return message;
  }
  const content = (message as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    return message;
  }

  let changed = false;
  const sanitizedContent = content.map((part) => {
    if (!part || typeof part !== "object") {
      return part;
    }
    const textPart = part as { type?: unknown; text?: unknown };
    if (textPart.type !== "text" || typeof textPart.text !== "string") {
      return part;
    }
    const sanitizedText = stripAssistantInternalScaffolding(textPart.text);
    if (sanitizedText === textPart.text) {
      return part;
    }
    changed = true;
    return { ...textPart, text: sanitizedText };
  });

  return changed
    ? ({
        ...(message as unknown as Record<string, unknown>),
        content: sanitizedContent,
      } as import("@mariozechner/pi-agent-core").AgentMessage)
    : message;
}

/**
 * Apply the tool-result guard to a SessionManager exactly once and expose
 * a flush method on the instance for easy teardown handling.
 */
export function guardSessionManager(
  sessionManager: SessionManager,
  opts?: {
    agentId?: string;
    sessionKey?: string;
    inputProvenance?: InputProvenance;
    allowSyntheticToolResults?: boolean;
    allowedToolNames?: Iterable<string>;
  },
): GuardedSessionManager {
  if (typeof (sessionManager as GuardedSessionManager).flushPendingToolResults === "function") {
    return sessionManager as GuardedSessionManager;
  }

  const hookRunner = getGlobalHookRunner();
  const beforeMessageWrite = hookRunner?.hasHooks("before_message_write")
    ? (event: { message: import("@mariozechner/pi-agent-core").AgentMessage }) => {
        return hookRunner.runBeforeMessageWrite(event, {
          agentId: opts?.agentId,
          sessionKey: opts?.sessionKey,
        });
      }
    : undefined;

  const transform = hookRunner?.hasHooks("tool_result_persist")
    ? // oxlint-disable-next-line typescript/no-explicit-any
      (message: any, meta: { toolCallId?: string; toolName?: string; isSynthetic?: boolean }) => {
        const out = hookRunner.runToolResultPersist(
          {
            toolName: meta.toolName,
            toolCallId: meta.toolCallId,
            message,
            isSynthetic: meta.isSynthetic,
          },
          {
            agentId: opts?.agentId,
            sessionKey: opts?.sessionKey,
            toolName: meta.toolName,
            toolCallId: meta.toolCallId,
          },
        );
        return out?.message ?? message;
      }
    : undefined;

  const guard = installSessionToolResultGuard(sessionManager, {
    transformMessageForPersistence: (message) =>
      sanitizeAssistantTranscriptMessage(
        applyInputProvenanceToUserMessage(message, opts?.inputProvenance),
      ),
    transformToolResultForPersistence: transform,
    allowSyntheticToolResults: opts?.allowSyntheticToolResults,
    allowedToolNames: opts?.allowedToolNames,
    beforeMessageWriteHook: beforeMessageWrite,
  });
  (sessionManager as GuardedSessionManager).flushPendingToolResults = guard.flushPendingToolResults;
  (sessionManager as GuardedSessionManager).clearPendingToolResults = guard.clearPendingToolResults;
  return sessionManager as GuardedSessionManager;
}
