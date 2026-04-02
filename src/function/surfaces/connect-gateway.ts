import { ErrorCodes, errorShape } from "../../gateway/protocol/index.js";
import type { GatewayRequestHandlers } from "../../gateway/server-methods/types.js";

export const connectHandlers: GatewayRequestHandlers = {
  connect: ({ respond }) => {
    respond(
      false,
      undefined,
      errorShape(ErrorCodes.INVALID_REQUEST, "connect is only valid as the first request"),
    );
  },
};
