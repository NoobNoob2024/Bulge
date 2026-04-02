import {
  buildNodePairApprove,
  buildNodePairList,
  buildNodePairReject,
  buildNodePairRequest,
  buildNodePairVerify,
} from "../../function/surfaces/nodes-pairing-surface.js";
import {
  ErrorCodes,
  errorShape,
  validateNodePairApproveParams,
  validateNodePairListParams,
  validateNodePairRejectParams,
  validateNodePairRequestParams,
  validateNodePairVerifyParams,
} from "../protocol/index.js";
import { respondInvalidParams, respondUnavailableOnThrow } from "./transport-helpers.js";
import type { GatewayRequestHandlers } from "./types.js";

export const nodePairingHandlers: GatewayRequestHandlers = {
  "node.pair.request": async ({ params, respond, context }) => {
    if (!validateNodePairRequestParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pair.request",
        validator: validateNodePairRequestParams,
      });
      return;
    }
    const request = params as Parameters<typeof buildNodePairRequest>[0]["request"];
    await respondUnavailableOnThrow(respond, async () => {
      const result = await buildNodePairRequest({ request, context });
      respond(true, result, undefined);
    });
  },
  "node.pair.list": async ({ params, respond }) => {
    if (!validateNodePairListParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pair.list",
        validator: validateNodePairListParams,
      });
      return;
    }
    await respondUnavailableOnThrow(respond, async () => {
      respond(true, await buildNodePairList(), undefined);
    });
  },
  "node.pair.approve": async ({ params, respond, context }) => {
    if (!validateNodePairApproveParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pair.approve",
        validator: validateNodePairApproveParams,
      });
      return;
    }
    const { requestId } = params as { requestId: string };
    try {
      respond(true, await buildNodePairApprove({ requestId, context }), undefined);
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          error instanceof Error && error.message === "unknown requestId"
            ? ErrorCodes.INVALID_REQUEST
            : ErrorCodes.UNAVAILABLE,
          error instanceof Error ? error.message : "node pair approve failed",
        ),
      );
    }
  },
  "node.pair.reject": async ({ params, respond, context }) => {
    if (!validateNodePairRejectParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pair.reject",
        validator: validateNodePairRejectParams,
      });
      return;
    }
    const { requestId } = params as { requestId: string };
    try {
      respond(true, await buildNodePairReject({ requestId, context }), undefined);
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          error instanceof Error && error.message === "unknown requestId"
            ? ErrorCodes.INVALID_REQUEST
            : ErrorCodes.UNAVAILABLE,
          error instanceof Error ? error.message : "node pair reject failed",
        ),
      );
    }
  },
  "node.pair.verify": async ({ params, respond }) => {
    if (!validateNodePairVerifyParams(params)) {
      respondInvalidParams({
        respond,
        method: "node.pair.verify",
        validator: validateNodePairVerifyParams,
      });
      return;
    }
    await respondUnavailableOnThrow(respond, async () => {
      const result = await buildNodePairVerify(params as { nodeId: string; token: string });
      respond(true, result, undefined);
    });
  },
};
