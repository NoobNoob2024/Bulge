import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CURRENT_SESSION_VERSION } from "@mariozechner/pi-coding-agent";
import type { SessionUsageAccounting } from "../../config/sessions/types.js";
import type {
  ContextAssemblyReceipt,
  ContextAssemblySourceReceipt,
  UsageLedgerBillableEstimate,
  UsageLedgerCounters,
  UsageLedgerDelta,
  UsageLedgerEvent,
  UsageTokenTally,
} from "./types.js";
import { CONTEXT_ASSEMBLY_RECEIPT_CUSTOM_TYPE, USAGE_LEDGER_CUSTOM_TYPE } from "./types.js";

type UsageLedgerState = {
  runId: string;
  sessionId: string;
  sessionKey?: string;
  provider?: string;
  model?: string;
  tokens: Required<UsageTokenTally>;
  counters: UsageLedgerCounters;
  billableEstimate: UsageLedgerBillableEstimate;
  events: UsageLedgerEvent[];
};

const zeroTokens = (): Required<UsageTokenTally> => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  total: 0,
});

const zeroCounters = (): UsageLedgerCounters => ({
  modelCalls: 0,
  reviewerCalls: 0,
  fallbackCalls: 0,
  compactionCalls: 0,
  memoryLookups: 0,
  embeddingCalls: 0,
  rerankCalls: 0,
  toolLlmCalls: 0,
  apiOverheadEvents: 0,
  orchestrationEvents: 0,
});

const zeroBillableEstimate = (): UsageLedgerBillableEstimate => ({
  total: 0,
  model: 0,
  apiOverhead: 0,
});

const ensureSessionLedgerFile = (sessionFile: string, sessionId: string) => {
  if (fs.existsSync(sessionFile)) {
    return;
  }
  fs.mkdirSync(path.dirname(sessionFile), { recursive: true });
  const header = {
    type: "session",
    version: CURRENT_SESSION_VERSION,
    id: sessionId,
    timestamp: new Date().toISOString(),
    cwd: process.cwd(),
  };
  fs.writeFileSync(sessionFile, `${JSON.stringify(header)}\n`, {
    encoding: "utf-8",
    mode: 0o600,
  });
};

const generateLedgerEntryId = (): string => crypto.randomBytes(4).toString("hex");

const resolveParentEntryId = (sessionFile: string): string | undefined => {
  const raw = fs.readFileSync(sessionFile, "utf-8");
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      const parsed = JSON.parse(lines[i] ?? "") as { id?: unknown; type?: unknown };
      if (typeof parsed.id === "string" && parsed.id.trim()) {
        return parsed.id;
      }
    } catch {
      continue;
    }
  }
  return undefined;
};

const appendCustomKernelEntry = (params: {
  sessionFile: string;
  sessionId: string;
  customType: string;
  data: unknown;
}) => {
  ensureSessionLedgerFile(params.sessionFile, params.sessionId);
  const parentId = resolveParentEntryId(params.sessionFile);
  const entry = {
    type: "custom",
    customType: params.customType,
    data: params.data,
    id: generateLedgerEntryId(),
    ...(parentId ? { parentId } : {}),
    timestamp: new Date().toISOString(),
  };
  fs.appendFileSync(params.sessionFile, `${JSON.stringify(entry)}\n`, "utf-8");
};

const asPositiveFinite = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
};

const addTokens = (target: Required<UsageTokenTally>, tokens?: UsageTokenTally) => {
  if (!tokens) {
    return;
  }
  target.input += asPositiveFinite(tokens.input);
  target.output += asPositiveFinite(tokens.output);
  target.cacheRead += asPositiveFinite(tokens.cacheRead);
  target.cacheWrite += asPositiveFinite(tokens.cacheWrite);
  const explicitTotal = asPositiveFinite(tokens.total);
  target.total +=
    explicitTotal ||
    asPositiveFinite(tokens.input) +
      asPositiveFinite(tokens.output) +
      asPositiveFinite(tokens.cacheRead) +
      asPositiveFinite(tokens.cacheWrite);
};

const incrementCounters = (counters: UsageLedgerCounters, event: UsageLedgerEvent, count: number) => {
  switch (event.kind) {
    case "model_call":
      counters.modelCalls += count;
      return;
    case "reviewer_call":
      counters.reviewerCalls += count;
      return;
    case "fallback_call":
      counters.fallbackCalls += count;
      return;
    case "compaction_call":
      counters.compactionCalls += count;
      return;
    case "memory_lookup":
      counters.memoryLookups += count;
      return;
    case "embedding_call":
      counters.embeddingCalls += count;
      return;
    case "rerank_call":
      counters.rerankCalls += count;
      return;
    case "tool_llm_call":
      counters.toolLlmCalls += count;
      return;
    case "api_overhead":
      counters.apiOverheadEvents += count;
      return;
    case "orchestration":
      counters.orchestrationEvents += count;
      return;
  }
};

export function createUsageLedger(params: {
  runId: string;
  sessionId: string;
  sessionKey?: string;
  provider?: string;
  model?: string;
}): UsageLedgerState {
  return {
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    provider: params.provider,
    model: params.model,
    tokens: zeroTokens(),
    counters: zeroCounters(),
    billableEstimate: zeroBillableEstimate(),
    events: [],
  };
}

export function recordUsageLedgerEvent(state: UsageLedgerState, event: UsageLedgerEvent): void {
  const count = Math.max(1, Math.floor(asPositiveFinite(event.count) || 1));
  incrementCounters(state.counters, event, count);
  addTokens(state.tokens, event.tokens);

  const billableCost = asPositiveFinite(event.billableCost);
  if (billableCost > 0) {
    state.billableEstimate.total += billableCost;
    if (event.kind === "model_call" || event.kind === "reviewer_call" || event.kind === "tool_llm_call") {
      state.billableEstimate.model += billableCost;
    } else {
      state.billableEstimate.apiOverhead += billableCost;
    }
  }

  state.events.push({
    ...event,
    count,
    billableCost: billableCost || undefined,
  });
}

export function finalizeUsageLedger(state: UsageLedgerState): UsageLedgerDelta {
  return {
    version: 1,
    runId: state.runId,
    sessionId: state.sessionId,
    sessionKey: state.sessionKey,
    provider: state.provider,
    model: state.model,
    tokens: { ...state.tokens },
    counters: { ...state.counters },
    billableEstimate: { ...state.billableEstimate },
    events: state.events.map((event) => ({
      ...event,
      tokens: event.tokens ? { ...event.tokens } : undefined,
    })),
  };
}

export function buildContextAssemblyReceipt(params: {
  runId: string;
  sessionId: string;
  sessionKey?: string;
  provider: string;
  model: string;
  contextWindowTokens?: number;
  contextTokenBudget?: number;
  compactionCount?: number;
  promptChars?: number;
  sources: ContextAssemblySourceReceipt[];
}): ContextAssemblyReceipt {
  return {
    version: 1,
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    provider: params.provider,
    model: params.model,
    contextWindowTokens: params.contextWindowTokens,
    contextTokenBudget: params.contextTokenBudget,
    compactionCount: params.compactionCount,
    promptChars: params.promptChars,
    sources: params.sources,
  };
}

export function buildReviewerUsageLedgerEvent(params: {
  usage: SessionUsageAccounting;
  note?: string;
}): UsageLedgerEvent {
  return {
    kind: "reviewer_call",
    provider: params.usage.provider,
    model: params.usage.model,
    count: Math.max(1, params.usage.count || 1),
    tokens: {
      input: params.usage.input,
      output: params.usage.output,
      cacheRead: params.usage.cacheRead,
      cacheWrite: params.usage.cacheWrite,
      total: params.usage.totalTokens,
    },
    billableCost: params.usage.totalCost,
    note: params.note,
  };
}

export function appendUsageLedgerToSessionFile(params: {
  sessionFile: string;
  runId: string;
  sessionId: string;
  sessionKey?: string;
  provider?: string;
  model?: string;
  events: UsageLedgerEvent[];
}): void {
  if (!params.sessionFile.trim() || params.events.length === 0) {
    return;
  }
  ensureSessionLedgerFile(params.sessionFile, params.sessionId);
  const ledger = createUsageLedger({
    runId: params.runId,
    sessionId: params.sessionId,
    sessionKey: params.sessionKey,
    provider: params.provider,
    model: params.model,
  });
  for (const event of params.events) {
    recordUsageLedgerEvent(ledger, event);
  }
  appendCustomKernelEntry({
    sessionFile: params.sessionFile,
    sessionId: params.sessionId,
    customType: USAGE_LEDGER_CUSTOM_TYPE,
    data: finalizeUsageLedger(ledger),
  });
}

export function appendContextAssemblyReceiptToSessionFile(params: {
  sessionFile: string;
  receipt: ContextAssemblyReceipt;
}): void {
  if (!params.sessionFile.trim()) {
    return;
  }
  appendCustomKernelEntry({
    sessionFile: params.sessionFile,
    sessionId: params.receipt.sessionId,
    customType: CONTEXT_ASSEMBLY_RECEIPT_CUSTOM_TYPE,
    data: params.receipt,
  });
}

export function buildFallbackUsageLedgerEvents(
  attempts: Array<{
    provider?: string;
    model?: string;
    error?: string;
    reason?: string;
    status?: number;
    code?: string;
  }>,
): UsageLedgerEvent[] {
  return attempts.map((attempt) => ({
    kind: "fallback_call",
    provider: attempt.provider,
    model: attempt.model,
    note: [attempt.reason, attempt.status ? `status=${attempt.status}` : "", attempt.code, attempt.error]
      .filter(Boolean)
      .join(" | "),
  }));
}
