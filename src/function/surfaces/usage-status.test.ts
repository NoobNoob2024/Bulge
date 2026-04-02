import { describe, expect, test, vi } from "vitest";

vi.mock("../../infra/provider-usage.js", () => ({
  loadProviderUsageSummary: vi.fn().mockResolvedValue({
    providers: [{ providerId: "openai", configured: true }],
    totals: { sessions: 1, tokens: 42, spend: 0.12 },
  }),
}));

describe("buildUsageStatus", () => {
  test("returns provider usage summary from infra loader", async () => {
    const { buildUsageStatus } = await import("./usage-status.js");
    await expect(buildUsageStatus()).resolves.toEqual({
      providers: [{ providerId: "openai", configured: true }],
      totals: { sessions: 1, tokens: 42, spend: 0.12 },
    });
  });
});
