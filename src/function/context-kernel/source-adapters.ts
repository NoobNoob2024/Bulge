import type { AgentMessage } from "@mariozechner/pi-agent-core";
import { CURRENT_MESSAGE_MARKER } from "../../auto-reply/reply/mentions.js";
import {
  estimateHistoryMessageChars,
  limitHistoryTurnsToBudget,
} from "../../agents/pi-embedded-runner/history.js";
import {
  getToolResultTextLength,
  summarizeSettledToolResultsForReplay,
  truncateOversizedToolResultsInMessages,
} from "../../agents/pi-embedded-runner/tool-result-truncation.js";
import {
  buildPersonaSnapshot,
  isPersonaContextFile,
} from "../../core/context-kernel/persona-snapshot.js";
import type { ContextBudgetPlan } from "../../core/context-kernel/budget.js";
import type { ContextAssemblySourceReceipt } from "../../core/context-kernel/types.js";
import type { HistoryEntry } from "../../auto-reply/reply/history.js";

type ContextMessageMetrics = {
  messages: number;
  chars: number;
  toolResultMessages: number;
  toolResultChars: number;
};

function estimateMessageMetrics(messages: AgentMessage[]): ContextMessageMetrics {
  let chars = 0;
  let toolResultMessages = 0;
  let toolResultChars = 0;
  for (const message of messages) {
    chars += estimateHistoryMessageChars(message);
    if ((message as { role?: string }).role === "toolResult") {
      toolResultMessages += 1;
      toolResultChars += getToolResultTextLength(message);
    }
  }
  return {
    messages: messages.length,
    chars,
    toolResultMessages,
    toolResultChars,
  };
}

function sameMessageArray(a: AgentMessage[], b: AgentMessage[]): boolean {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function buildStageReceipt(params: {
  kind: ContextAssemblySourceReceipt["kind"];
  before: AgentMessage[];
  after: AgentMessage[];
  modeWhenChanged: ContextAssemblySourceReceipt["mode"];
  reasonWhenChanged: string;
  noDataReason: string;
  onlyToolResults?: boolean;
}): ContextAssemblySourceReceipt {
  const rawMetrics = estimateMessageMetrics(params.before);
  const keptMetrics = estimateMessageMetrics(params.after);
  const rawItems = params.onlyToolResults ? rawMetrics.toolResultMessages : rawMetrics.messages;
  const keptItems = params.onlyToolResults ? keptMetrics.toolResultMessages : keptMetrics.messages;
  const rawChars = params.onlyToolResults ? rawMetrics.toolResultChars : rawMetrics.chars;
  const keptChars = params.onlyToolResults ? keptMetrics.toolResultChars : keptMetrics.chars;

  if (rawItems === 0) {
    return {
      kind: params.kind,
      mode: "dropped",
      raw: { items: 0, chars: 0 },
      kept: { items: 0, chars: 0 },
      reason: params.noDataReason,
    };
  }

  const changed = !sameMessageArray(params.before, params.after) || rawChars !== keptChars;
  return {
    kind: params.kind,
    mode: changed ? params.modeWhenChanged : "full",
    raw: { items: rawItems, chars: rawChars },
    kept: { items: keptItems, chars: keptChars },
    reason: changed ? params.reasonWhenChanged : "within_budget",
  };
}

function truncateTextToBudget(text: string, charBudget: number): string {
  if (charBudget <= 0 || text.length <= charBudget) {
    return text;
  }
  const marker = "\n\n[truncated for context budget]";
  if (charBudget <= marker.length) {
    return text.slice(0, charBudget);
  }
  return `${text.slice(0, charBudget - marker.length).trimEnd()}${marker}`;
}

export function adaptSessionTurnsSource(params: {
  messages: AgentMessage[];
  turnLimit?: number;
  contextBudgetPlan?: ContextBudgetPlan;
}): { messages: AgentMessage[]; receipt: ContextAssemblySourceReceipt } {
  const limited = limitHistoryTurnsToBudget({
    messages: params.messages,
    turnLimit: params.turnLimit,
    tokenBudget: params.contextBudgetPlan?.historyTokenBudget,
    charsPerToken: params.contextBudgetPlan?.charsPerToken,
  });
  return {
    messages: limited,
    receipt: buildStageReceipt({
      kind: "session_history",
      before: params.messages,
      after: limited,
      modeWhenChanged: "truncated",
      reasonWhenChanged: "budget_pressure",
      noDataReason: "no_session_history",
    }),
  };
}

export function adaptToolResultReplaySource(params: {
  messages: AgentMessage[];
}): {
  messages: AgentMessage[];
  summarizedCount: number;
  receipt: ContextAssemblySourceReceipt;
} {
  const replaySummary = summarizeSettledToolResultsForReplay(params.messages);
  return {
    messages: replaySummary.messages,
    summarizedCount: replaySummary.summarizedCount,
    receipt: buildStageReceipt({
      kind: "tool_result_replay",
      before: params.messages,
      after: replaySummary.messages,
      modeWhenChanged: "summary",
      reasonWhenChanged:
        replaySummary.summarizedCount > 0 ? "replay_hygiene" : "within_budget",
      noDataReason: "no_tool_results",
      onlyToolResults: true,
    }),
  };
}

export function adaptToolResultBudgetSource(params: {
  messages: AgentMessage[];
  contextBudgetPlan?: ContextBudgetPlan;
}): {
  messages: AgentMessage[];
  truncatedCount: number;
  receipt: ContextAssemblySourceReceipt;
} {
  const toolBudgeted = params.contextBudgetPlan
    ? truncateOversizedToolResultsInMessages(
        params.messages,
        params.contextBudgetPlan.contextWindowTokens,
      )
    : { messages: params.messages, truncatedCount: 0 };
  return {
    messages: toolBudgeted.messages,
    truncatedCount: toolBudgeted.truncatedCount,
    receipt: buildStageReceipt({
      kind: "tool_result_budget",
      before: params.messages,
      after: toolBudgeted.messages,
      modeWhenChanged: "truncated",
      reasonWhenChanged:
        toolBudgeted.truncatedCount > 0 ? "budget_pressure" : "within_budget",
      noDataReason: "no_tool_results",
      onlyToolResults: true,
    }),
  };
}

export function adaptMemorySource(params: {
  systemPromptAddition?: string;
  contextBudgetPlan?: ContextBudgetPlan;
}): {
  text?: string;
  receipt: ContextAssemblySourceReceipt;
} {
  const rawText = params.systemPromptAddition?.trim() || undefined;
  const text =
    rawText && params.contextBudgetPlan?.memoryCharBudget
      ? truncateTextToBudget(rawText, params.contextBudgetPlan.memoryCharBudget)
      : rawText;
  const truncated = Boolean(rawText && text && rawText !== text);
  return {
    text,
    receipt: {
      kind: "system_prompt_addition",
      mode: text ? (truncated ? "truncated" : "summary") : "dropped",
      raw: { items: rawText ? 1 : 0, chars: rawText?.length ?? 0 },
      kept: { items: text ? 1 : 0, chars: text?.length ?? 0 },
      reason: text
        ? truncated
          ? "budget_pressure"
          : "context_engine_assemble"
        : "no_system_prompt_addition",
    },
  };
}

export function adaptPersonaSnapshotSource(params: {
  path: string;
  content: string;
}): {
  text: string;
  receipt: ContextAssemblySourceReceipt;
} {
  const text = buildPersonaSnapshot(params);
  return {
    text,
    receipt: {
      kind: "injected_files",
      mode: "summary",
      raw: { items: 1, chars: params.content.length },
      kept: { items: 1, chars: text.length },
      reason: "persona_snapshot",
    },
  };
}

export function adaptContextFileSource(params: {
  path: string;
  content: string;
}): {
  heading: string;
  text: string;
  receipt: ContextAssemblySourceReceipt;
} {
  if (isPersonaContextFile(params.path)) {
    const persona = adaptPersonaSnapshotSource(params);
    return {
      heading: `${params.path} (persona snapshot)`,
      text: persona.text,
      receipt: persona.receipt,
    };
  }
  return {
    heading: params.path,
    text: params.content,
    receipt: {
      kind: "injected_files",
      mode: "full",
      raw: { items: 1, chars: params.content.length },
      kept: { items: 1, chars: params.content.length },
      reason: "within_budget",
    },
  };
}

export function adaptGroupHistorySource(params: {
  entries: HistoryEntry[];
  currentMessage: string;
  formatEntry: (entry: HistoryEntry) => string;
  lineBreak?: string;
  excludeLast?: boolean;
}): {
  text: string;
  receipt: ContextAssemblySourceReceipt;
} {
  const lineBreak = params.lineBreak ?? "\n";
  const entries = params.excludeLast === false ? params.entries : params.entries.slice(0, -1);
  const historyText = entries.map(params.formatEntry).join(lineBreak);
  const text = historyText.trim()
    ? ["[Chat messages since your last reply - for context]", historyText, "", CURRENT_MESSAGE_MARKER, params.currentMessage].join(
        lineBreak,
      )
    : params.currentMessage;
  return {
    text,
    receipt: {
      kind: "system_prompt_addition",
      mode: historyText.trim() ? "summary" : "dropped",
      raw: { items: entries.length, chars: historyText.length },
      kept: { items: entries.length, chars: historyText.length },
      reason: historyText.trim() ? "group_history_context" : "no_group_history",
    },
  };
}
