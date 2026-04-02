import {
  buildChannelsLogout,
  buildChannelsStatus,
} from "../../function/surfaces/channels-surface.js";
import {
  ErrorCodes,
  errorShape,
  formatValidationErrors,
  validateChannelsLogoutParams,
  validateChannelsStatusParams,
} from "../../gateway/protocol/index.js";
import { formatForLog } from "../../gateway/ws-log.js";
import type { GatewayRequestHandlers } from "../../gateway/server-methods/types.js";

export const channelsHandlers: GatewayRequestHandlers = {
  "channels.status": async ({ params, respond, context }) => {
    if (!validateChannelsStatusParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid channels.status params: ${formatValidationErrors(validateChannelsStatusParams.errors)}`,
        ),
      );
      return;
    }
    const payload = await buildChannelsStatus({
      probe: (params as { probe?: boolean }).probe,
      timeoutMs: (params as { timeoutMs?: unknown }).timeoutMs as number | undefined,
      context,
    });
    respond(true, payload, undefined);
  },
  "channels.logout": async ({ params, respond, context }) => {
    if (!validateChannelsLogoutParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid channels.logout params: ${formatValidationErrors(validateChannelsLogoutParams.errors)}`,
        ),
      );
      return;
    }
    try {
      const payload = await buildChannelsLogout({
        channel: (params as { channel?: unknown }).channel,
        accountId: (params as { accountId?: unknown }).accountId,
        context,
      });
      respond(true, payload, undefined);
    } catch (err) {
      const message = err instanceof Error ? err.message : formatForLog(err);
      const invalid =
        message === "invalid channels.logout channel" ||
        message.startsWith("channel ") ||
        message === "config invalid; fix it before logging out";
      respond(
        false,
        undefined,
        errorShape(invalid ? ErrorCodes.INVALID_REQUEST : ErrorCodes.UNAVAILABLE, message),
      );
    }
  },
};
