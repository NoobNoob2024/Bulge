import {
  approveNodePairing,
  listNodePairing,
  rejectNodePairing,
  requestNodePairing,
  verifyNodeToken,
} from "../../infra/node-pairing.js";
import type { GatewayRequestContext } from "../../gateway/server-methods/types.js";

export async function buildNodePairRequest(params: {
  request: Parameters<typeof requestNodePairing>[0];
  context: GatewayRequestContext;
}) {
  const result = await requestNodePairing(params.request);
  if (result.status === "pending" && result.created) {
    params.context.broadcast("node.pair.requested", result.request, {
      dropIfSlow: true,
    });
  }
  return result;
}

export async function buildNodePairList() {
  return await listNodePairing();
}

export async function buildNodePairApprove(params: {
  requestId: string;
  context: GatewayRequestContext;
}) {
  const approved = await approveNodePairing(params.requestId);
  if (!approved) {
    throw new Error("unknown requestId");
  }
  params.context.broadcast(
    "node.pair.resolved",
    {
      requestId: params.requestId,
      nodeId: approved.node.nodeId,
      decision: "approved",
      ts: Date.now(),
    },
    { dropIfSlow: true },
  );
  return approved;
}

export async function buildNodePairReject(params: {
  requestId: string;
  context: GatewayRequestContext;
}) {
  const rejected = await rejectNodePairing(params.requestId);
  if (!rejected) {
    throw new Error("unknown requestId");
  }
  params.context.broadcast(
    "node.pair.resolved",
    {
      requestId: params.requestId,
      nodeId: rejected.nodeId,
      decision: "rejected",
      ts: Date.now(),
    },
    { dropIfSlow: true },
  );
  return rejected;
}

export async function buildNodePairVerify(params: {
  nodeId: string;
  token: string;
}) {
  return await verifyNodeToken(params.nodeId, params.token);
}
