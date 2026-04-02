import {
  approveDevicePairing,
  getPairedDevice,
  listDevicePairing,
  removePairedDevice,
  type DeviceAuthToken,
  type RotateDeviceTokenDenyReason,
  rejectDevicePairing,
  revokeDeviceToken,
  rotateDeviceToken,
  summarizeDeviceTokens,
} from "../../infra/device-pairing.js";
import { normalizeDeviceAuthScopes } from "../../core/shared/device-auth.js";
import { roleScopesAllow } from "../../core/shared/operator-scope-compat.js";
import type { GatewayRequestContext } from "../../gateway/server-methods/types.js";

export const DEVICE_TOKEN_ROTATION_DENIED_MESSAGE = "device token rotation denied";

export function redactPairedDevice(
  device: { tokens?: Record<string, DeviceAuthToken> } & Record<string, unknown>,
) {
  const { tokens, approvedScopes: _approvedScopes, ...rest } = device;
  return {
    ...rest,
    tokens: summarizeDeviceTokens(tokens),
  };
}

export function resolveMissingRequestedScope(params: {
  role: string;
  requestedScopes: readonly string[];
  callerScopes: readonly string[];
}): string | null {
  for (const scope of params.requestedScopes) {
    if (
      !roleScopesAllow({
        role: params.role,
        requestedScopes: [scope],
        allowedScopes: params.callerScopes,
      })
    ) {
      return scope;
    }
  }
  return null;
}

export function logDeviceTokenRotationDenied(params: {
  log: { warn: (message: string) => void };
  deviceId: string;
  role: string;
  reason: RotateDeviceTokenDenyReason | "caller-missing-scope" | "unknown-device-or-role";
  scope?: string | null;
}) {
  const suffix = params.scope ? ` scope=${params.scope}` : "";
  params.log.warn(
    `device token rotation denied device=${params.deviceId} role=${params.role} reason=${params.reason}${suffix}`,
  );
}

export async function buildDevicePairList() {
  const list = await listDevicePairing();
  return {
    pending: list.pending,
    paired: list.paired.map((device) => redactPairedDevice(device)),
  };
}

export async function buildDevicePairApprove(params: {
  requestId: string;
  callerScopes: readonly string[];
  context: GatewayRequestContext;
}) {
  const approved = await approveDevicePairing(params.requestId, {
    callerScopes: params.callerScopes,
  });
  if (!approved) {
    throw new Error("unknown requestId");
  }
  if (approved.status === "forbidden") {
    throw new Error(`missing scope: ${approved.missingScope}`);
  }
  params.context.logGateway.info(
    `device pairing approved device=${approved.device.deviceId} role=${approved.device.role ?? "unknown"}`,
  );
  params.context.broadcast(
    "device.pair.resolved",
    {
      requestId: params.requestId,
      deviceId: approved.device.deviceId,
      decision: "approved",
      ts: Date.now(),
    },
    { dropIfSlow: true },
  );
  return {
    requestId: params.requestId,
    device: redactPairedDevice(approved.device),
  };
}

export async function buildDevicePairReject(params: {
  requestId: string;
  context: GatewayRequestContext;
}) {
  const rejected = await rejectDevicePairing(params.requestId);
  if (!rejected) {
    throw new Error("unknown requestId");
  }
  params.context.broadcast(
    "device.pair.resolved",
    {
      requestId: params.requestId,
      deviceId: rejected.deviceId,
      decision: "rejected",
      ts: Date.now(),
    },
    { dropIfSlow: true },
  );
  return rejected;
}

export async function buildDevicePairRemove(params: {
  deviceId: string;
  context: GatewayRequestContext;
}) {
  const removed = await removePairedDevice(params.deviceId);
  if (!removed) {
    throw new Error("unknown deviceId");
  }
  params.context.logGateway.info(`device pairing removed device=${removed.deviceId}`);
  return removed;
}

export async function buildDeviceTokenRotate(params: {
  deviceId: string;
  role: string;
  scopes?: string[];
  callerScopes: readonly string[];
  context: GatewayRequestContext;
}) {
  const pairedDevice = await getPairedDevice(params.deviceId);
  if (!pairedDevice) {
    logDeviceTokenRotationDenied({
      log: params.context.logGateway,
      deviceId: params.deviceId,
      role: params.role,
      reason: "unknown-device-or-role",
    });
    throw new Error(DEVICE_TOKEN_ROTATION_DENIED_MESSAGE);
  }
  const requestedScopes = normalizeDeviceAuthScopes(
    params.scopes ?? pairedDevice.tokens?.[params.role.trim()]?.scopes ?? pairedDevice.scopes,
  );
  const missingScope = resolveMissingRequestedScope({
    role: params.role,
    requestedScopes,
    callerScopes: params.callerScopes,
  });
  if (missingScope) {
    logDeviceTokenRotationDenied({
      log: params.context.logGateway,
      deviceId: params.deviceId,
      role: params.role,
      reason: "caller-missing-scope",
      scope: missingScope,
    });
    throw new Error(DEVICE_TOKEN_ROTATION_DENIED_MESSAGE);
  }
  const rotated = await rotateDeviceToken({
    deviceId: params.deviceId,
    role: params.role,
    scopes: params.scopes,
  });
  if (!rotated.ok) {
    logDeviceTokenRotationDenied({
      log: params.context.logGateway,
      deviceId: params.deviceId,
      role: params.role,
      reason: rotated.reason,
    });
    throw new Error(DEVICE_TOKEN_ROTATION_DENIED_MESSAGE);
  }
  const entry = rotated.entry;
  params.context.logGateway.info(
    `device token rotated device=${params.deviceId} role=${entry.role} scopes=${entry.scopes.join(",")}`,
  );
  return {
    deviceId: params.deviceId,
    role: entry.role,
    token: entry.token,
    scopes: entry.scopes,
    rotatedAtMs: entry.rotatedAtMs ?? entry.createdAtMs,
  };
}

export async function buildDeviceTokenRevoke(params: {
  deviceId: string;
  role: string;
  context: GatewayRequestContext;
}) {
  const entry = await revokeDeviceToken({ deviceId: params.deviceId, role: params.role });
  if (!entry) {
    throw new Error("unknown deviceId/role");
  }
  params.context.logGateway.info(`device token revoked device=${params.deviceId} role=${entry.role}`);
  return {
    deviceId: params.deviceId,
    role: entry.role,
    revokedAtMs: entry.revokedAtMs ?? Date.now(),
  };
}
