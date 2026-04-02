import { describe, expect, it, vi } from "vitest";
import { makeResponse } from "../test-utils/provider-usage-fetch.js";
import { fetchOpenAIUsage } from "./provider-usage.fetch.openai.js";

describe("fetchOpenAIUsage", () => {
  it("summarizes 30-day organization costs", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-24T00:00:00Z"));

    const mockFetch = async () =>
      makeResponse(200, {
        data: [
          { amount: { value: 1.25, currency: "usd" } },
          { amount: { value: 2.75, currency: "usd" } },
        ],
      });

    const result = await fetchOpenAIUsage("key", 5000, mockFetch as unknown as typeof fetch);

    expect(result.provider).toBe("openai");
    expect(result.windows).toEqual([]);
    expect(result.plan).toBe("$4.00 / last 30d");

    vi.useRealTimers();
  });
});
