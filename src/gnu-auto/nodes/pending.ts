import {
  drainNodePendingWork,
  enqueueNodePendingWork,
  type NodePendingWorkPriority,
  type NodePendingWorkType,
} from "../../gateway/node-pending-work.js";
import { ErrorCodes, errorShape } from "../../gateway/protocol/index.js";
import { maybeSendNodeWakeNudge, maybeWakeNodeWithApns, NODE_WAKE_RECONNECT_RETRY_WAIT_MS, NODE_WAKE_RECONNECT_WAIT_MS, waitForNodeReconnect } from "./runtime.js";
import type { GatewayClient, GatewayRequestContext } from "../../gateway/server-methods/types.js";
export { buildNodePendingAck, buildNodePendingPull } from "./runtime.js";

function resolveClientNodeId(
  client: GatewayClient | null,
): string | null {
  const nodeId = client?.connect?.device?.id ?? client?.connect?.client?.id ?? "";
  const trimmed = nodeId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function buildNodePendingDrain(params: {
  client: GatewayClient | null;
  maxItems?: number;
}) {
  const nodeId = resolveClientNodeId(params.client);
  if (!nodeId) {
    throw errorShape(
      ErrorCodes.INVALID_REQUEST,
      "node.pending.drain requires a connected device identity",
    );
  }
  const drained = drainNodePendingWork(nodeId, {
    maxItems: params.maxItems,
    includeDefaultStatus: true,
  });
  return { nodeId, ...drained };
}

export async function buildNodePendingEnqueue(params: {
  nodeId: string;
  type: NodePendingWorkType;
  priority?: NodePendingWorkPriority;
  expiresInMs?: number;
  wake?: boolean;
  context: GatewayRequestContext;
}) {
  const queued = enqueueNodePendingWork({
    nodeId: params.nodeId,
    type: params.type,
    priority: params.priority,
    expiresInMs: params.expiresInMs,
  });
  let wakeTriggered = false;
  if (params.wake !== false && !queued.deduped && !params.context.nodeRegistry.get(params.nodeId)) {
    const wakeReqId = queued.item.id;
    params.context.logGateway.info(
      `node pending wake start node=${params.nodeId} req=${wakeReqId} type=${queued.item.type}`,
    );
    const wake = await maybeWakeNodeWithApns(params.nodeId, { wakeReason: "node.pending" });
    params.context.logGateway.info(
      `node pending wake stage=wake1 node=${params.nodeId} req=${wakeReqId} available=${wake.available} throttled=${wake.throttled} path=${wake.path} durationMs=${wake.durationMs} apnsStatus=${wake.apnsStatus ?? -1} apnsReason=${wake.apnsReason ?? "-"}`,
    );
    wakeTriggered = wake.available;
    if (wake.available) {
      const reconnected = await waitForNodeReconnect({
        nodeId: params.nodeId,
        context: params.context,
        timeoutMs: NODE_WAKE_RECONNECT_WAIT_MS,
      });
      params.context.logGateway.info(
        `node pending wake stage=wait1 node=${params.nodeId} req=${wakeReqId} reconnected=${reconnected} timeoutMs=${NODE_WAKE_RECONNECT_WAIT_MS}`,
      );
    }
    if (!params.context.nodeRegistry.get(params.nodeId) && wake.available) {
      const retryWake = await maybeWakeNodeWithApns(params.nodeId, {
        force: true,
        wakeReason: "node.pending",
      });
      params.context.logGateway.info(
        `node pending wake stage=wake2 node=${params.nodeId} req=${wakeReqId} force=true available=${retryWake.available} throttled=${retryWake.throttled} path=${retryWake.path} durationMs=${retryWake.durationMs} apnsStatus=${retryWake.apnsStatus ?? -1} apnsReason=${retryWake.apnsReason ?? "-"}`,
      );
      if (retryWake.available) {
        const reconnected = await waitForNodeReconnect({
          nodeId: params.nodeId,
          context: params.context,
          timeoutMs: NODE_WAKE_RECONNECT_RETRY_WAIT_MS,
        });
        params.context.logGateway.info(
          `node pending wake stage=wait2 node=${params.nodeId} req=${wakeReqId} reconnected=${reconnected} timeoutMs=${NODE_WAKE_RECONNECT_RETRY_WAIT_MS}`,
        );
      }
    }
    if (!params.context.nodeRegistry.get(params.nodeId)) {
      const nudge = await maybeSendNodeWakeNudge(params.nodeId);
      params.context.logGateway.info(
        `node pending wake nudge node=${params.nodeId} req=${wakeReqId} sent=${nudge.sent} throttled=${nudge.throttled} reason=${nudge.reason} durationMs=${nudge.durationMs} apnsStatus=${nudge.apnsStatus ?? -1} apnsReason=${nudge.apnsReason ?? "-"}`,
      );
      params.context.logGateway.warn(
        `node pending wake done node=${params.nodeId} req=${wakeReqId} connected=false reason=not_connected`,
      );
    } else {
      params.context.logGateway.info(
        `node pending wake done node=${params.nodeId} req=${wakeReqId} connected=true`,
      );
    }
  }
  return {
    nodeId: params.nodeId,
    revision: queued.revision,
    queued: queued.item,
    wakeTriggered,
  };
}
