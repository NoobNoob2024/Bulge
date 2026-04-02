import { describe, expect, it } from "vitest";
import { makeResponse } from "../test-utils/provider-usage-fetch.js";
import { fetchVercelAiGatewayUsage } from "./provider-usage.fetch.vercel-ai-gateway.js";

describe("fetchVercelAiGatewayUsage", () => {
  it("reads remaining and used credits from the Vercel AI Gateway credits API", async () => {
    const mockFetch = async () =>
      makeResponse(200, {
        remaining: 8,
        used: 2,
      });

    const result = await fetchVercelAiGatewayUsage(
      "key",
      5000,
      mockFetch as unknown as typeof fetch,
    );

    expect(result.provider).toBe("vercel-ai-gateway");
    expect(result.windows[0]?.label).toBe("Credits");
    expect(result.windows[0]?.usedPercent).toBe(20);
    expect(result.plan).toContain("$8.00 left");
    expect(result.plan).toContain("$2.00 used");
  });
});
