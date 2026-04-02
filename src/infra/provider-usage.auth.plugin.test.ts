import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveProviderUsageAuthWithPluginMock = vi.fn();

vi.mock("../gnu-auto/providers/runtime.js", () => ({
  resolveProviderUsageAuthWithPlugin: (...args: unknown[]) =>
    resolveProviderUsageAuthWithPluginMock(...args),
}));

import { resolveProviderAuths } from "./provider-usage.auth.js";

describe("resolveProviderAuths plugin seam", () => {
  beforeEach(() => {
    resolveProviderUsageAuthWithPluginMock.mockReset();
    resolveProviderUsageAuthWithPluginMock.mockResolvedValue(null);
  });

  it("prefers plugin-owned usage auth when available", async () => {
    resolveProviderUsageAuthWithPluginMock.mockResolvedValueOnce({
      token: "plugin-zai-token",
    });

    await expect(
      resolveProviderAuths({
        providers: ["unsupported-provider"] as never,
      }),
    ).resolves.toEqual([
      {
        provider: "unsupported-provider",
        token: "plugin-zai-token",
      },
    ]);
  });
});
