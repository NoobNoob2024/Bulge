import { describe, expect, it } from "vitest";
import { makeResponse } from "../test-utils/provider-usage-fetch.js";
import { fetchOpenRouterUsage } from "./provider-usage.fetch.openrouter.js";

describe("fetchOpenRouterUsage", () => {
  it("reads credits and usage from the OpenRouter credits API", async () => {
    const mockFetch = async () =>
      makeResponse(200, {
        data: {
          total_credits: 17.5,
          total_usage: 2.5,
        },
      });

    const result = await fetchOpenRouterUsage("key", 5000, mockFetch as unknown as typeof fetch);

    expect(result.provider).toBe("openrouter");
    expect(result.windows[0]?.label).toBe("Credits");
    expect(result.windows[0]?.usedPercent).toBe(12.5);
    expect(result.plan).toContain("$17.50 left");
    expect(result.plan).toContain("$2.50 used");
  });
});
