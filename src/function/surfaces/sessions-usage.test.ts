import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { withEnvAsync } from "../../test-utils/env.js";

vi.mock("../../config/config.js", () => {
  return {
    loadConfig: vi.fn(() => ({
      agents: {
        list: [{ id: "main" }, { id: "opus" }],
      },
      session: {},
    })),
  };
});

vi.mock("./session-store.js", async () => {
  const actual = await vi.importActual<typeof import("./session-store.js")>(
    "./session-store.js",
  );
  return {
    ...actual,
    loadCombinedSessionStoreForGateway: vi.fn(() => ({ storePath: "(multiple)", store: {} })),
  };
});

vi.mock("../../infra/session-cost-usage.js", async () => {
  const actual = await vi.importActual<typeof import("../../infra/session-cost-usage.js")>(
    "../../infra/session-cost-usage.js",
  );
  return {
    ...actual,
    discoverAllSessions: vi.fn(async (params?: { agentId?: string }) => {
      if (params?.agentId === "main") {
        return [
          {
            sessionId: "s-main",
            sessionFile: "/tmp/agents/main/sessions/s-main.jsonl",
            mtime: 100,
            firstUserMessage: "hello",
          },
        ];
      }
      if (params?.agentId === "opus") {
        return [
          {
            sessionId: "s-opus",
            sessionFile: "/tmp/agents/opus/sessions/s-opus.jsonl",
            mtime: 200,
            firstUserMessage: "hi",
          },
        ];
      }
      return [];
    }),
    loadSessionCostSummary: vi.fn(async () => ({
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      totalCost: 0,
      inputCost: 0,
      outputCost: 0,
      cacheReadCost: 0,
      cacheWriteCost: 0,
      apiOverheadCost: 0,
      apiOverheadEntries: 0,
      missingCostEntries: 0,
    })),
    loadSessionUsageTimeSeries: vi.fn(async () => ({
      sessionId: "s-opus",
      points: [],
    })),
    loadSessionLogs: vi.fn(async () => []),
  };
});

import {
  discoverAllSessions,
  loadSessionCostSummary,
  loadSessionLogs,
  loadSessionUsageTimeSeries,
} from "../../infra/session-cost-usage.js";
import { loadCombinedSessionStoreForGateway } from "./session-store.js";
import {
  __test,
  buildSessionsUsage,
  buildSessionsUsageLogs,
  buildSessionsUsageTimeseries,
} from "./sessions-usage.js";

const BASE_USAGE_RANGE = {
  startDate: "2026-02-01",
  endDate: "2026-02-02",
  limit: 10,
} as const;

describe("sessions usage surfaces", () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("discovers sessions across configured agents and keeps agentId in key", async () => {
    const discovered = await __test.discoverAllSessionsForUsage({
      config: {
        agents: { list: [{ id: "main" }, { id: "opus" }] },
        session: {},
      } as never,
      startMs: 1,
      endMs: 2,
    });

    expect(discovered).toHaveLength(2);
    expect(vi.mocked(discoverAllSessions)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(discoverAllSessions).mock.calls[0]?.[0]?.agentId).toBe("main");
    expect(vi.mocked(discoverAllSessions).mock.calls[1]?.[0]?.agentId).toBe("opus");

    const result = await buildSessionsUsage(BASE_USAGE_RANGE);
    expect(result.sessions).toHaveLength(2);
    expect(result.sessions[0]?.key).toBe("agent:opus:s-opus");
    expect(result.sessions[0]?.agentId).toBe("opus");
    expect(result.sessions[1]?.key).toBe("agent:main:s-main");
    expect(result.sessions[1]?.agentId).toBe("main");
  });

  it("resolves store entries by sessionId when queried via discovered agent-prefixed key", async () => {
    const storeKey = "agent:opus:slack:dm:u123";
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "bulge-usage-test-"));

    try {
      await withEnvAsync({ BULGE_STATE_DIR: stateDir }, async () => {
        const agentSessionsDir = path.join(stateDir, "agents", "opus", "sessions");
        fs.mkdirSync(agentSessionsDir, { recursive: true });
        const sessionFile = path.join(agentSessionsDir, "s-opus.jsonl");
        fs.writeFileSync(sessionFile, "", "utf-8");

        vi.mocked(loadCombinedSessionStoreForGateway).mockReturnValue({
          storePath: "(multiple)",
          store: {
            [storeKey]: {
              sessionId: "s-opus",
              sessionFile: "s-opus.jsonl",
              label: "Named session",
              updatedAt: 999,
            },
          },
        });

        const result = await buildSessionsUsage({
          ...BASE_USAGE_RANGE,
          key: "agent:opus:s-opus",
        });

        expect(result.sessions).toHaveLength(1);
        expect(result.sessions[0]?.key).toBe(storeKey);
        expect(vi.mocked(loadSessionCostSummary)).toHaveBeenCalled();
        expect(
          vi.mocked(loadSessionCostSummary).mock.calls.some((call) => call[0]?.agentId === "opus"),
        ).toBe(true);
      });
    } finally {
      fs.rmSync(stateDir, { recursive: true, force: true });
    }
  });

  it("rejects traversal-style keys in specific session usage lookups", async () => {
    await expect(
      buildSessionsUsage({
        ...BASE_USAGE_RANGE,
        key: "agent:opus:../../etc/passwd",
      }),
    ).rejects.toThrow("Invalid session reference");
  });

  it("passes parsed agentId into sessions.usage.timeseries", async () => {
    await buildSessionsUsageTimeseries({
      key: "agent:opus:s-opus",
    });

    expect(vi.mocked(loadSessionUsageTimeSeries)).toHaveBeenCalled();
    expect(vi.mocked(loadSessionUsageTimeSeries).mock.calls[0]?.[0]?.agentId).toBe("opus");
  });

  it("passes parsed agentId into sessions.usage.logs", async () => {
    await buildSessionsUsageLogs({
      key: "agent:opus:s-opus",
    });

    expect(vi.mocked(loadSessionLogs)).toHaveBeenCalled();
    expect(vi.mocked(loadSessionLogs).mock.calls[0]?.[0]?.agentId).toBe("opus");
  });

  it("folds hidden reviewer usage into session and aggregate totals", async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "bulge-usage-hidden-test-"));

    try {
      await withEnvAsync({ BULGE_STATE_DIR: stateDir }, async () => {
        const agentSessionsDir = path.join(stateDir, "agents", "opus", "sessions");
        fs.mkdirSync(agentSessionsDir, { recursive: true });
        fs.writeFileSync(path.join(agentSessionsDir, "s-opus.jsonl"), "", "utf-8");

        vi.mocked(loadCombinedSessionStoreForGateway).mockReturnValue({
          storePath: "(multiple)",
          store: {
            "agent:opus:s-opus": {
              sessionId: "s-opus",
              sessionFile: "s-opus.jsonl",
              updatedAt: 999,
              hiddenUsage: {
                reviewer: {
                  input: 5,
                  output: 3,
                  cacheRead: 2,
                  cacheWrite: 0,
                  totalTokens: 10,
                  totalCost: 0.25,
                  inputCost: 0.1,
                  outputCost: 0.1,
                  cacheReadCost: 0.05,
                  cacheWriteCost: 0,
                  count: 1,
                  provider: "google",
                  model: "gemini-3.1-flash-preview",
                },
              },
            },
          },
        });
        vi.mocked(loadSessionCostSummary).mockResolvedValueOnce({
          input: 10,
          output: 20,
          cacheRead: 0,
          cacheWrite: 0,
          totalTokens: 30,
          totalCost: 1,
          inputCost: 0.4,
          outputCost: 0.6,
          cacheReadCost: 0,
          cacheWriteCost: 0,
          apiOverheadCost: 0,
          apiOverheadEntries: 0,
          missingCostEntries: 0,
        } as never);

        const result = await buildSessionsUsage({
          ...BASE_USAGE_RANGE,
          key: "agent:opus:s-opus",
        });

        expect(result.totals.totalTokens).toBe(40);
        expect(result.totals.totalCost).toBe(1.25);
        expect(result.hiddenUsage?.reviewer?.totalTokens).toBe(10);
        expect(result.sessions[0]?.usage?.totalTokens).toBe(40);
        expect(result.sessions[0]?.hiddenUsage?.reviewer?.totalCost).toBe(0.25);
      });
    } finally {
      fs.rmSync(stateDir, { recursive: true, force: true });
    }
  });

  it("rejects traversal-style keys in timeseries/log lookups", async () => {
    await expect(
      buildSessionsUsageTimeseries({
        key: "agent:opus:../../etc/passwd",
      }),
    ).rejects.toThrow("Invalid session key");

    await expect(
      buildSessionsUsageLogs({
        key: "agent:opus:../../etc/passwd",
      }),
    ).rejects.toThrow("Invalid session key");
  });
});
