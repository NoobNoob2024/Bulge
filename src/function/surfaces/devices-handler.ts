import {
  buildDevicePairApprove,
  buildDevicePairList,
  buildDevicePairReject,
  buildDevicePairRemove,
  buildDeviceTokenRevoke,
  buildDeviceTokenRotate,
  DEVICE_TOKEN_ROTATION_DENIED_MESSAGE,
} from "../../function/surfaces/devices-surface.js";
import {
  ErrorCodes,
  errorShape,
  formatValidationErrors,
  validateDevicePairApproveParams,
  validateDevicePairListParams,
  validateDevicePairRemoveParams,
  validateDevicePairRejectParams,
  validateDeviceTokenRevokeParams,
  validateDeviceTokenRotateParams,
} from "../../gateway/protocol/index.js";
import type { GatewayRequestHandlers } from "../../gateway/server-methods/types.js";

export const deviceHandlers: GatewayRequestHandlers = {
  "device.pair.list": async ({ params, respond }) => {
    if (!validateDevicePairListParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid device.pair.list params: ${formatValidationErrors(
            validateDevicePairListParams.errors,
          )}`,
        ),
      );
      return;
    }
    respond(true, await buildDevicePairList(), undefined);
  },
  "device.pair.approve": async ({ params, respond, context, client }) => {
    if (!validateDevicePairApproveParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid device.pair.approve params: ${formatValidationErrors(
            validateDevicePairApproveParams.errors,
          )}`,
        ),
      );
      return;
    }
    try {
      const payload = await buildDevicePairApprove({
        requestId: (params as { requestId: string }).requestId,
        callerScopes: Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [],
        context,
      });
      respond(true, payload, undefined);
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          error instanceof Error ? error.message : "device pairing approval failed",
        ),
      );
    }
  },
  "device.pair.reject": async ({ params, respond, context }) => {
    if (!validateDevicePairRejectParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid device.pair.reject params: ${formatValidationErrors(
            validateDevicePairRejectParams.errors,
          )}`,
        ),
      );
      return;
    }
    try {
      respond(
        true,
        await buildDevicePairReject({
          requestId: (params as { requestId: string }).requestId,
          context,
        }),
        undefined,
      );
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          error instanceof Error ? error.message : "device pairing rejection failed",
        ),
      );
    }
  },
  "device.pair.remove": async ({ params, respond, context }) => {
    if (!validateDevicePairRemoveParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid device.pair.remove params: ${formatValidationErrors(
            validateDevicePairRemoveParams.errors,
          )}`,
        ),
      );
      return;
    }
    try {
      respond(
        true,
        await buildDevicePairRemove({
          deviceId: (params as { deviceId: string }).deviceId,
          context,
        }),
        undefined,
      );
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          error instanceof Error ? error.message : "device pairing removal failed",
        ),
      );
    }
  },
  "device.token.rotate": async ({ params, respond, context, client }) => {
    if (!validateDeviceTokenRotateParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid device.token.rotate params: ${formatValidationErrors(
            validateDeviceTokenRotateParams.errors,
          )}`,
        ),
      );
      return;
    }
    try {
      const typed = params as { deviceId: string; role: string; scopes?: string[] };
      respond(
        true,
        await buildDeviceTokenRotate({
          deviceId: typed.deviceId,
          role: typed.role,
          scopes: typed.scopes,
          callerScopes: Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [],
          context,
        }),
        undefined,
      );
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          error instanceof Error ? error.message : DEVICE_TOKEN_ROTATION_DENIED_MESSAGE,
        ),
      );
    }
  },
  "device.token.revoke": async ({ params, respond, context }) => {
    if (!validateDeviceTokenRevokeParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid device.token.revoke params: ${formatValidationErrors(
            validateDeviceTokenRevokeParams.errors,
          )}`,
        ),
      );
      return;
    }
    try {
      const typed = params as { deviceId: string; role: string };
      respond(
        true,
        await buildDeviceTokenRevoke({
          deviceId: typed.deviceId,
          role: typed.role,
          context,
        }),
        undefined,
      );
    } catch (error) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          error instanceof Error ? error.message : "device token revoke failed",
        ),
      );
    }
  },
};
