export const CONTEXT_ASSEMBLY_RECEIPT_CUSTOM_TYPE = "bulge:context-assembly-receipt";
export const USAGE_LEDGER_CUSTOM_TYPE = "bulge:usage-ledger";

export type ContextSourceKind =
  | "user_prompt"
  | "images"
  | "system_prompt"
  | "extra_system_prompt"
  | "skills_prompt"
  | "bootstrap_files"
  | "injected_files"
  | "tools"
  | "client_tools"
  | "session_history"
  | "tool_result_replay"
  | "tool_result_budget"
  | "tool_pairing_repair"
  | "context_engine_messages"
  | "system_prompt_addition";

export type ContextCompressionMode = "full" | "summary" | "truncated" | "receipt_only" | "dropped";

export type ContextSourceUnits = {
  chars?: number;
  items?: number;
  tokens?: number;
};

export type ContextAssemblySourceReceipt = {
  kind: ContextSourceKind;
  mode: ContextCompressionMode;
  raw?: ContextSourceUnits;
  kept?: ContextSourceUnits;
  reason?: string;
};

export type ContextAssemblyReceipt = {
  version: 1;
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
};

export type UsageTokenTally = {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  total?: number;
};

export type UsageLedgerEventKind =
  | "model_call"
  | "reviewer_call"
  | "fallback_call"
  | "compaction_call"
  | "memory_lookup"
  | "embedding_call"
  | "rerank_call"
  | "tool_llm_call"
  | "api_overhead"
  | "orchestration";

export type UsageLedgerEvent = {
  kind: UsageLedgerEventKind;
  count?: number;
  provider?: string;
  model?: string;
  tokens?: UsageTokenTally;
  billableCost?: number;
  note?: string;
};

export type UsageLedgerCounters = {
  modelCalls: number;
  reviewerCalls: number;
  fallbackCalls: number;
  compactionCalls: number;
  memoryLookups: number;
  embeddingCalls: number;
  rerankCalls: number;
  toolLlmCalls: number;
  apiOverheadEvents: number;
  orchestrationEvents: number;
};

export type UsageLedgerBillableEstimate = {
  total: number;
  model: number;
  apiOverhead: number;
};

export type UsageLedgerDelta = {
  version: 1;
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
