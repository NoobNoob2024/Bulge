import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  appendContextAssemblyReceiptToSessionFile,
  appendUsageLedgerToSessionFile,
  buildFallbackUsageLedgerEvents,
  buildContextAssemblyReceipt,
  buildReviewerUsageLedgerEvent,
  createUsageLedger,
  finalizeUsageLedger,
  recordUsageLedgerEvent,
} from "./usage-ledger.js";

describe("context kernel usage ledger", () => {
  it("aggregates counters, tokens, and billable estimates by event kind", () => {
    const ledger = createUsageLedger({
      runId: "run-1",
      sessionId: "session-1",
      sessionKey: "agent:dev:main",
      provider: "google",
      model: "gemini-3.1-pro-preview",
    });

    recordUsageLedgerEvent(ledger, {
      kind: "model_call",
      provider: "google",
      model: "gemini-3.1-pro-preview",
      tokens: { input: 10, output: 5, total: 15 },
      billableCost: 0.12,
    });
    recordUsageLedgerEvent(ledger, {
      kind: "compaction_call",
      count: 2,
      billableCost: 0.03,
    });
    recordUsageLedgerEvent(ledger, {
      kind: "memory_lookup",
      billableCost: 0.01,
    });

    const delta = finalizeUsageLedger(ledger);
    expect(delta.tokens).toEqual({
      input: 10,
      output: 5,
      cacheRead: 0,
      cacheWrite: 0,
      total: 15,
    });
    expect(delta.counters).toEqual({
      modelCalls: 1,
      reviewerCalls: 0,
      fallbackCalls: 0,
      compactionCalls: 2,
      memoryLookups: 1,
      embeddingCalls: 0,
      rerankCalls: 0,
      toolLlmCalls: 0,
      apiOverheadEvents: 0,
      orchestrationEvents: 0,
    });
    expect(delta.billableEstimate).toEqual({
      total: 0.16,
      model: 0.12,
      apiOverhead: 0.04,
    });
  });

  it("writes reviewer and fallback overhead into a transcript custom entry", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "bulge-ledger-append-"));
    const sessionFile = path.join(root, "session.jsonl");

    appendUsageLedgerToSessionFile({
      sessionFile,
      runId: "run-ledger-append",
      sessionId: "session-ledger-append",
      sessionKey: "agent:dev:main",
      provider: "openai",
      model: "gpt-5",
      events: [
        buildReviewerUsageLedgerEvent({
          usage: {
            input: 11,
            output: 7,
            cacheRead: 0,
            cacheWrite: 0,
            totalTokens: 18,
            totalCost: 0.03,
            inputCost: 0.01,
            outputCost: 0.02,
            cacheReadCost: 0,
            cacheWriteCost: 0,
            count: 1,
            provider: "openai",
            model: "gpt-5-mini",
          },
          note: "review",
        }),
        ...buildFallbackUsageLedgerEvents([
          {
            provider: "anthropic",
            model: "claude-opus",
            error: "rate limited",
            status: 429,
          },
        ]),
      ],
    });

    const lines = (await fs.readFile(sessionFile, "utf-8"))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { customType?: string; data?: Record<string, unknown> });
    const entry = lines.find((line) => line.customType === "bulge:usage-ledger");
    expect(entry?.data).toMatchObject({
      runId: "run-ledger-append",
      sessionId: "session-ledger-append",
      sessionKey: "agent:dev:main",
      provider: "openai",
      model: "gpt-5",
      counters: {
        reviewerCalls: 1,
        fallbackCalls: 1,
      },
      tokens: {
        input: 11,
        output: 7,
        total: 18,
      },
      billableEstimate: {
        total: 0.03,
        model: 0.03,
        apiOverhead: 0,
      },
    });
  });

  it("writes a context assembly receipt into a transcript custom entry", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "bulge-receipt-append-"));
    const sessionFile = path.join(root, "session.jsonl");
    const receipt = buildContextAssemblyReceipt({
      runId: "run-receipt-append",
      sessionId: "session-receipt-append",
      sessionKey: "agent:dev:main",
      provider: "codex-cli",
      model: "gpt-5.2-codex",
      promptChars: 321,
      sources: [
        {
          kind: "user_prompt",
          mode: "full",
          raw: { chars: 12 },
          kept: { chars: 12 },
          reason: "cli_prompt_captured",
        },
      ],
    });

    appendContextAssemblyReceiptToSessionFile({ sessionFile, receipt });

    const lines = (await fs.readFile(sessionFile, "utf-8"))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { customType?: string; data?: Record<string, unknown> });
    const entry = lines.find((line) => line.customType === "bulge:context-assembly-receipt");
    expect(entry?.data).toMatchObject({
      runId: "run-receipt-append",
      sessionId: "session-receipt-append",
      sessionKey: "agent:dev:main",
      provider: "codex-cli",
      model: "gpt-5.2-codex",
      promptChars: 321,
      sources: [
        expect.objectContaining({
          kind: "user_prompt",
          mode: "full",
        }),
      ],
    });
  });
});
