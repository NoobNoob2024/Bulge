import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OpenClawConfig } from "../../config/config.js";

vi.mock("../../infra/session-cost-usage.js", async () => {
  const actual = await vi.importActual<typeof import("../../infra/session-cost-usage.js")>(
    "../../infra/session-cost-usage.js",
  );
  return {
    ...actual,
    loadCostUsageSummary: vi.fn(async () => ({
      updatedAt: Date.now(),
      startDate: "2026-02-01",
      endDate: "2026-02-02",
      daily: [],
      totals: { totalTokens: 1, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalCost: 0 },
    })),
  };
});

vi.mock("./session-store.js", async () => {
  const actual = await vi.importActual<typeof import("./session-store.js")>("./session-store.js");
  return {
    ...actual,
    loadCombinedSessionStoreForGateway: vi.fn(() => ({ storePath: "(multiple)", store: {} })),
  };
});

import { loadCostUsageSummary } from "../../infra/session-cost-usage.js";
import { loadCombinedSessionStoreForGateway } from "./session-store.js";
import { __test, buildUsageCost } from "./usage-cost.js";

describe("usage-cost surface helpers", () => {
  const dayMs = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    __test.costUsageCache.clear();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("parseDateRange uses specific UTC offset for explicit dates", () => {
    const range = __test.parseDateRange({
      startDate: "2026-02-01",
      endDate: "2026-02-02",
      mode: "specific",
      utcOffset: "UTC+5:30",
    });
    const start = Date.UTC(2026, 1, 1) - 5.5 * 60 * 60 * 1000;
    const endStart = Date.UTC(2026, 1, 2) - 5.5 * 60 * 60 * 1000;
    expect(range.startMs).toBe(start);
    expect(range.endMs).toBe(endStart + dayMs - 1);
  });

  it("loadCostUsageSummaryCached caches within TTL", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-02-05T00:00:00.000Z"));

    const config = {} as OpenClawConfig;
    const a = await __test.loadCostUsageSummaryCached({ startMs: 1, endMs: 2, config });
    const b = await __test.loadCostUsageSummaryCached({ startMs: 1, endMs: 2, config });

    expect(a.totals.totalTokens).toBe(1);
    expect(b.totals.totalTokens).toBe(1);
    expect(vi.mocked(loadCostUsageSummary)).toHaveBeenCalledTimes(1);
  });

  it("buildUsageCost folds hidden reviewer usage into totals", async () => {
    vi.mocked(loadCombinedSessionStoreForGateway).mockReturnValue({
      storePath: "(multiple)",
      store: {
        "agent:main:s1": {
          sessionId: "s1",
          updatedAt: Date.UTC(2026, 1, 1, 12, 0, 0),
          hiddenUsage: {
            reviewer: {
              input: 4,
              output: 2,
              cacheRead: 1,
              cacheWrite: 0,
              totalTokens: 7,
              totalCost: 0.5,
              inputCost: 0.2,
              outputCost: 0.2,
              cacheReadCost: 0.1,
              cacheWriteCost: 0,
              count: 1,
            },
          },
        },
      },
    } as never);

    const summary = await buildUsageCost({
      config: {} as OpenClawConfig,
      startDate: "2026-02-01",
      endDate: "2026-02-02",
    });

    expect(summary.totals.totalTokens).toBe(8);
    expect(summary.totals.totalCost).toBe(0.5);
  });
});
