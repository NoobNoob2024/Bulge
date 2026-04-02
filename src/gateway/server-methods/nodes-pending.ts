import { type NodePendingWorkPriority, type NodePendingWorkType } from "../node-pending-work.js";
import {
  ErrorCodes,
  errorShape,
  validateNodeListParams,
  validateNodePendingAckParams,
  validateNodePendingDrainParams,
  validateNodePendingEnqueueParams,
} from "../protocol/index.js";
import { respondInvalidParams, respondUnavailableOnThrow } from "./transport-helpers.js";
import {
  buildNodePendingAck,
  buildNodePendingDrain,
  buildNodePendingEnqueue,
  buildNodePendingPull,
} from "../../gnu-auto/nodes/pending.js";
import type { GatewayRequestHandlers } from "./types.js";

export const nodePendingHandlers: GatewayRequestHandlers = {
  "node.pending.pull": async ({ params, respond, client }) => {
    if (!validateNodeListParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pending.pull",
        validator: validateNodeListParams,
      });
      return;
    }
    try {
      respond(true, buildNodePendingPull({ client }), undefined);
    } catch (err) {
      const shaped = err && typeof err === "object" && "code" in (err) ? err : errorShape(ErrorCodes.INVALID_REQUEST, String(err));
      respond(false, undefined, shaped as never);
    }
  },
  "node.pending.ack": async ({ params, respond, client }) => {
    if (!validateNodePendingAckParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pending.ack",
        validator: validateNodePendingAckParams,
      });
      return;
    }
    try {
      respond(true, buildNodePendingAck({ client, ids: params.ids ?? [] }), undefined);
    } catch (err) {
      const shaped = err && typeof err === "object" && "code" in (err) ? err : errorShape(ErrorCodes.INVALID_REQUEST, String(err));
      respond(false, undefined, shaped as never);
    }
  },
  "node.pending.drain": async ({ params, respond, client }) => {
    if (!validateNodePendingDrainParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pending.drain",
        validator: validateNodePendingDrainParams,
      });
      return;
    }
    try {
      respond(true, buildNodePendingDrain({
        client,
        maxItems: (params as { maxItems?: number }).maxItems,
      }), undefined);
    } catch (err) {
      const shaped = err && typeof err === "object" && "code" in (err) ? err : errorShape(ErrorCodes.INVALID_REQUEST, String(err));
      respond(false, undefined, shaped as never);
    }
  },
  "node.pending.enqueue": async ({ params, respond, context }) => {
    if (!validateNodePendingEnqueueParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pending.enqueue",
        validator: validateNodePendingEnqueueParams,
      });
      return;
    }
    const p = params as {
      nodeId: string;
      type: NodePendingWorkType;
      priority?: NodePendingWorkPriority;
      expiresInMs?: number;
      wake?: boolean;
    };
    await respondUnavailableOnThrow(respond, async () => {
      respond(true, await buildNodePendingEnqueue({ ...p, context }), undefined);
    });
  },
};
