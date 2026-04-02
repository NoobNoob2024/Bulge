import { describe, expect, test, vi } from "vitest";

vi.mock("../../infra/device-pairing.js", () => ({
  approveDevicePairing: vi.fn(),
  getPairedDevice: vi.fn(),
  listDevicePairing: vi.fn(),
  removePairedDevice: vi.fn(),
  rejectDevicePairing: vi.fn(),
  revokeDeviceToken: vi.fn(),
  rotateDeviceToken: vi.fn(),
  summarizeDeviceTokens: vi.fn((tokens: Record<string, unknown> | undefined) =>
    tokens ? Object.values(tokens) : undefined,
  ),
}));

const context = {
  logGateway: {
    info: vi.fn(),
    warn: vi.fn(),
  },
  broadcast: vi.fn(),
} as any;

describe("devices surface", () => {
  test("redacts approvedScopes from listed paired devices", async () => {
    const { listDevicePairing } = await import("../../infra/device-pairing.js");
    vi.mocked(listDevicePairing).mockResolvedValueOnce({
      pending: [],
      paired: [
        {
          deviceId: "dev-1",
          approvedScopes: ["operator.admin"],
          tokens: {
            operator: {
              token: "secret",
              role: "operator",
              scopes: ["operator.pairing"],
              createdAtMs: 1,
            },
          },
        },
      ],
    } as any);
    const { buildDevicePairList } = await import("./devices-surface.js");
    const result = await buildDevicePairList();
    expect(result.paired[0]).not.toHaveProperty("approvedScopes");
    expect(result.paired[0]).toHaveProperty("tokens");
  });

  test("rejects token rotation when caller lacks requested scope", async () => {
    const { getPairedDevice } = await import("../../infra/device-pairing.js");
    vi.mocked(getPairedDevice).mockResolvedValueOnce({
      deviceId: "dev-1",
      scopes: ["operator.admin"],
    } as any);
    const { buildDeviceTokenRotate } = await import("./devices-surface.js");
    await expect(
      buildDeviceTokenRotate({
        deviceId: "dev-1",
        role: "operator",
        scopes: ["operator.admin"],
        callerScopes: ["operator.pairing"],
        context,
      }),
    ).rejects.toThrow("device token rotation denied");
    expect(context.logGateway.warn).toHaveBeenCalled();
  });
});
