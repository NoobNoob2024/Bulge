import { ErrorCodes, errorShape, validateNodeEventParams, validateNodeInvokeParams } from "../protocol/index.js";
import {
  buildNodeEvent,
  buildNodeInvoke,
  handleNodeInvokeResult,
} from "../../gnu-auto/nodes/runtime.js";
import {
  respondInvalidParams,
  respondUnavailableOnNodeInvokeError,
  respondUnavailableOnThrow,
} from "./transport-helpers.js";
import type { GatewayRequestHandlers } from "./types.js";

export const nodeRuntimeHandlers: GatewayRequestHandlers = {
  "node.invoke": async ({ params, respond, context, client, req }) => {
    if (!validateNodeInvokeParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.invoke",
        validator: validateNodeInvokeParams,
      });
      return;
    }
    try {
      const res = await buildNodeInvoke({
        request: params as {
          nodeId: string;
          command: string;
          params?: unknown;
          timeoutMs?: number;
          idempotencyKey: string;
        },
        context,
        client,
        reqId: req.id,
      });
      if (!res.ok) {
        respondUnavailableOnNodeInvokeError(respond, res.invokeError);
        return;
      }
      respond(true, res.payload, undefined);
    } catch (err) {
      const shaped =
        err && typeof err === "object" && "code" in (err)
          ? err
          : errorShape(ErrorCodes.UNAVAILABLE, String(err));
      respond(false, undefined, shaped as never);
    }
  },
  "node.invoke.result": handleNodeInvokeResult,
  "node.event": async ({ params, respond, context, client }) => {
    if (!validateNodeEventParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.event",
        validator: validateNodeEventParams,
      });
      return;
    }
    await respondUnavailableOnThrow(respond, async () => {
      respond(
        true,
        await buildNodeEvent({
          request: params as { event: string; payload?: unknown; payloadJSON?: string | null },
          context,
          client,
        }),
        undefined,
      );
    });
  },
};
