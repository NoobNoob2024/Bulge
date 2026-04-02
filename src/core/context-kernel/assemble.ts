import type { AgentMessage } from "@mariozechner/pi-agent-core";
import type { ContextEngine } from "../../context-engine/types.js";
import { sanitizeToolUseResultPairing } from "../../agents/session-transcript-repair.js";
import {
  adaptMemorySource,
  adaptSessionTurnsSource,
  adaptToolResultBudgetSource,
  adaptToolResultReplaySource,
} from "../../function/context-kernel/source-adapters.js";
import type { ContextBudgetPlan } from "./budget.js";
import type { ContextAssemblySourceReceipt } from "./types.js";

export type ContextAssemblyResult = {
  messages: AgentMessage[];
  estimatedTokens: number;
  systemPromptAddition?: string;
  sources: ContextAssemblySourceReceipt[];
};

export async function assembleContextMessages(params: {
  sessionId: string;
  sessionKey?: string;
  messages: AgentMessage[];
  turnLimit?: number;
  tokenBudget?: number;
  contextBudgetPlan?: ContextBudgetPlan;
  repairToolUseResultPairing?: boolean;
  contextEngine?: ContextEngine;
}): Promise<ContextAssemblyResult> {
  const sessionTurns = adaptSessionTurnsSource({
    messages: params.messages,
    turnLimit: params.turnLimit,
    contextBudgetPlan: params.contextBudgetPlan,
  });
  const replaySummary = adaptToolResultReplaySource({ messages: sessionTurns.messages });
  const toolBudgeted = adaptToolResultBudgetSource({
    messages: replaySummary.messages,
    contextBudgetPlan: params.contextBudgetPlan,
  });
  const repaired =
    params.repairToolUseResultPairing === true
      ? sanitizeToolUseResultPairing(toolBudgeted.messages)
      : toolBudgeted.messages;

  let finalMessages = repaired;
  let estimatedTokens = 0;
  let systemPromptAddition: string | undefined;
  let engineMessages = repaired;

  if (params.contextEngine) {
    const assembled = await params.contextEngine.assemble({
      sessionId: params.sessionId,
      sessionKey: params.sessionKey,
      messages: repaired,
      tokenBudget: params.tokenBudget,
    });
    engineMessages = assembled.messages;
    finalMessages = assembled.messages;
    estimatedTokens = assembled.estimatedTokens;
    systemPromptAddition = assembled.systemPromptAddition?.trim() || undefined;
  }
  const memorySource = adaptMemorySource({
    systemPromptAddition,
    contextBudgetPlan: params.contextBudgetPlan,
  });

  return {
    messages: finalMessages,
    estimatedTokens,
    systemPromptAddition: memorySource.text,
    sources: [
      sessionTurns.receipt,
      replaySummary.receipt,
      toolBudgeted.receipt,
      {
        kind: "tool_pairing_repair",
        mode:
          params.repairToolUseResultPairing === true && repaired !== toolBudgeted.messages
            ? "receipt_only"
            : "full",
        raw: { items: toolBudgeted.messages.length },
        kept: { items: repaired.length },
        reason:
          params.repairToolUseResultPairing === true ? "replay_hygiene" : "repair_disabled",
      },
      {
        kind: "context_engine_messages",
        mode: params.contextEngine ? "summary" : "dropped",
        raw: { items: repaired.length },
        kept: { items: engineMessages.length },
        reason: params.contextEngine ? "context_engine_assemble" : "no_context_engine",
      },
      memorySource.receipt,
    ],
  };
}
