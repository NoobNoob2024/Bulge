import {
  buildNodeCanvasCapabilityRefresh,
  buildNodeDescribe,
  buildNodeList,
  buildNodeRename,
} from "../../function/surfaces/nodes-status.js";
import {
  ErrorCodes,
  errorShape,
  validateNodeDescribeParams,
  validateNodeListParams,
  validateNodeRenameParams,
} from "../protocol/index.js";
import { respondInvalidParams, respondUnavailableOnThrow } from "./transport-helpers.js";
import type { GatewayRequestHandlers } from "./types.js";

export const nodeStatusHandlers: GatewayRequestHandlers = {
  "node.rename": async ({ params, respond }) => {
    if (!validateNodeRenameParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.rename",
        validator: validateNodeRenameParams,
      });
      return;
    }
    try {
      respond(
        true,
        await buildNodeRename(params as { nodeId: string; displayName: string }),
        undefined,
      );
    } catch (err) {
      const shaped =
        err && typeof err === "object" && "code" in (err)
          ? err
          : errorShape(ErrorCodes.UNAVAILABLE, String(err));
      respond(false, undefined, shaped as never);
    }
  },
  "node.list": async ({ params, respond, context }) => {
    if (!validateNodeListParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.list",
        validator: validateNodeListParams,
      });
      return;
    }
    await respondUnavailableOnThrow(respond, async () => {
      respond(true, await buildNodeList({ context }), undefined);
    });
  },
  "node.describe": async ({ params, respond, context }) => {
    if (!validateNodeDescribeParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.describe",
        validator: validateNodeDescribeParams,
      });
      return;
    }
    try {
      respond(
        true,
        await buildNodeDescribe({ nodeId: (params as { nodeId: string }).nodeId, context }),
        undefined,
      );
    } catch (err) {
      const shaped =
        err && typeof err === "object" && "code" in (err)
          ? err
          : errorShape(ErrorCodes.UNAVAILABLE, String(err));
      respond(false, undefined, shaped as never);
    }
  },
  "node.canvas.capability.refresh": async ({ params, respond, client }) => {
    if (!validateNodeListParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.canvas.capability.refresh",
        validator: validateNodeListParams,
      });
      return;
    }
    try {
      respond(true, buildNodeCanvasCapabilityRefresh({ client }), undefined);
    } catch (err) {
      const shaped =
        err && typeof err === "object" && "code" in (err)
          ? err
          : errorShape(ErrorCodes.UNAVAILABLE, String(err));
      respond(false, undefined, shaped as never);
    }
  },
};
