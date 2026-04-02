import { listDevicePairing } from "../../infra/device-pairing.js";
import { renamePairedNode } from "../../infra/node-pairing.js";
import {
  buildCanvasScopedHostUrl,
  CANVAS_CAPABILITY_TTL_MS,
  mintCanvasCapabilityToken,
} from "../../gateway/canvas-capability.js";
import { ErrorCodes, errorShape } from "../../gateway/protocol/index.js";
import type { GatewayClient, GatewayRequestContext } from "../../gateway/server-methods/types.js";
import { uniqueSortedStrings } from "../../gateway/server-methods/transport-helpers.js";
import { buildConnectNodeList } from "./connect-nodes.js";

function isNodeEntry(entry: { role?: string; roles?: string[] }) {
  if (entry.role === "node") {
    return true;
  }
  if (Array.isArray(entry.roles) && entry.roles.includes("node")) {
    return true;
  }
  return false;
}

export async function buildNodeList(params: { context: GatewayRequestContext }) {
  const list = await listDevicePairing();
  const connected = params.context.nodeRegistry.listConnected();
  const { nodes } = buildConnectNodeList({ paired: list.paired, connected });
  return { ts: Date.now(), nodes };
}

export async function buildNodeDescribe(params: {
  nodeId: string;
  context: GatewayRequestContext;
}) {
  const id = String(params.nodeId ?? "").trim();
  if (!id) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "nodeId required");
  }
  const list = await listDevicePairing();
  const paired = list.paired.find((n) => n.deviceId === id && isNodeEntry(n));
  const connected = params.context.nodeRegistry.listConnected();
  const live = connected.find((n) => n.nodeId === id);

  if (!paired && !live) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "unknown nodeId");
  }

  const caps = uniqueSortedStrings([...(live?.caps ?? [])]);
  const commands = uniqueSortedStrings([...(live?.commands ?? [])]);

  return {
    ts: Date.now(),
    nodeId: id,
    displayName: live?.displayName ?? paired?.displayName,
    platform: live?.platform ?? paired?.platform,
    version: live?.version,
    coreVersion: live?.coreVersion,
    uiVersion: live?.uiVersion,
    deviceFamily: live?.deviceFamily,
    modelIdentifier: live?.modelIdentifier,
    remoteIp: live?.remoteIp ?? paired?.remoteIp,
    caps,
    commands,
    pathEnv: live?.pathEnv,
    permissions: live?.permissions,
    connectedAtMs: live?.connectedAtMs,
    paired: Boolean(paired),
    connected: Boolean(live),
  };
}

export async function buildNodeRename(params: { nodeId: string; displayName: string }) {
  const trimmed = params.displayName.trim();
  if (!trimmed) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "displayName required");
  }
  const updated = await renamePairedNode(params.nodeId, trimmed);
  if (!updated) {
    throw errorShape(ErrorCodes.INVALID_REQUEST, "unknown nodeId");
  }
  return { nodeId: updated.nodeId, displayName: updated.displayName };
}

export function buildNodeCanvasCapabilityRefresh(params: { client: GatewayClient | null }) {
  const baseCanvasHostUrl = params.client?.canvasHostUrl?.trim() ?? "";
  if (!baseCanvasHostUrl) {
    throw errorShape(
      ErrorCodes.UNAVAILABLE,
      "canvas host unavailable for this node session",
    );
  }

  const canvasCapability = mintCanvasCapabilityToken();
  const canvasCapabilityExpiresAtMs = Date.now() + CANVAS_CAPABILITY_TTL_MS;
  const scopedCanvasHostUrl = buildCanvasScopedHostUrl(baseCanvasHostUrl, canvasCapability);
  if (!scopedCanvasHostUrl) {
    throw errorShape(ErrorCodes.UNAVAILABLE, "failed to mint scoped canvas host URL");
  }

  if (params.client) {
    params.client.canvasCapability = canvasCapability;
    params.client.canvasCapabilityExpiresAtMs = canvasCapabilityExpiresAtMs;
  }
  return {
    canvasCapability,
    canvasCapabilityExpiresAtMs,
    canvasHostUrl: scopedCanvasHostUrl,
  };
}
