import { describe, expect, it } from "vitest";
import { buildConnectNodeList } from "./connect-nodes.js";

describe("buildConnectNodeList", () => {
  it("merges paired and connected nodes into a single sorted surface payload", () => {
    const result = buildConnectNodeList({
      paired: [
        { deviceId: "b", displayName: "Bravo", role: "node", remoteIp: "10.0.0.2" },
        { deviceId: "a", displayName: "Alpha", role: "node", remoteIp: "10.0.0.1" },
      ],
      connected: [
        {
          nodeId: "b",
          displayName: "Bravo Live",
          caps: ["camera", "camera", "screen"],
          commands: ["screen.capture", "camera.open"],
          connectedAtMs: 5,
        },
      ],
    });

    expect(result.nodes).toEqual([
      expect.objectContaining({
        nodeId: "b",
        displayName: "Bravo Live",
        paired: true,
        connected: true,
        caps: ["camera", "screen"],
      }),
      expect.objectContaining({
        nodeId: "a",
        displayName: "Alpha",
        paired: true,
        connected: false,
      }),
    ]);
  });
});
