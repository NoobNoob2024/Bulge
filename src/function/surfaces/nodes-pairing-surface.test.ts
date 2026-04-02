import { describe, expect, test, vi } from "vitest";

vi.mock("../../infra/node-pairing.js", () => ({
  approveNodePairing: vi.fn(),
  listNodePairing: vi.fn(),
  rejectNodePairing: vi.fn(),
  requestNodePairing: vi.fn(),
  verifyNodeToken: vi.fn(),
}));

const context = {
  broadcast: vi.fn(),
} as any;

describe("nodes pairing surface", () => {
  test("broadcasts requested node pairing when a pending request is newly created", async () => {
    const { requestNodePairing } = await import("../../infra/node-pairing.js");
    vi.mocked(requestNodePairing).mockResolvedValueOnce({
      status: "pending",
      created: true,
      request: { requestId: "req-1", nodeId: "node-1" },
    } as any);
    const { buildNodePairRequest } = await import("./nodes-pairing-surface.js");
    const result = await buildNodePairRequest({
      request: { nodeId: "node-1" } as any,
      context,
    });
    expect(result).toMatchObject({ status: "pending", created: true });
    expect(context.broadcast).toHaveBeenCalledWith(
      "node.pair.requested",
      expect.objectContaining({ requestId: "req-1", nodeId: "node-1" }),
      { dropIfSlow: true },
    );
  });

  test("rejects unknown node pairing approvals", async () => {
    const { approveNodePairing } = await import("../../infra/node-pairing.js");
    vi.mocked(approveNodePairing).mockResolvedValueOnce(null as any);
    const { buildNodePairApprove } = await import("./nodes-pairing-surface.js");
    await expect(
      buildNodePairApprove({ requestId: "missing", context }),
    ).rejects.toThrow("unknown requestId");
  });
});
