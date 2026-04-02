import type { NodeListNode } from "../../core/shared/node-list-types.js";

type PairedNodeLike = {
  deviceId: string;
  displayName?: string;
  platform?: string;
  remoteIp?: string;
  role?: string;
  roles?: string[];
};

type ConnectedNodeLike = {
  nodeId: string;
  displayName?: string;
  platform?: string;
  version?: string;
  coreVersion?: string;
  uiVersion?: string;
  deviceFamily?: string;
  modelIdentifier?: string;
  remoteIp?: string;
  caps?: string[];
  commands?: string[];
  pathEnv?: string;
  permissions?: Record<string, boolean>;
  connectedAtMs?: number;
};

function uniqueSortedStrings(values: unknown[]) {
  return [...new Set(values.filter((value): value is string => typeof value === "string" && value.length > 0))]
    .toSorted((a, b) => a.localeCompare(b));
}

function isNodeEntry(entry: { role?: string; roles?: string[] }) {
  if (entry.role === "node") {
    return true;
  }
  if (Array.isArray(entry.roles) && entry.roles.includes("node")) {
    return true;
  }
  return false;
}

export function buildConnectNodeList(params: {
  paired: PairedNodeLike[];
  connected: ConnectedNodeLike[];
}): { nodes: NodeListNode[] } {
  const pairedById = new Map(
    params.paired
      .filter((entry) => isNodeEntry(entry))
      .map((entry) => [
        entry.deviceId,
        {
          nodeId: entry.deviceId,
          displayName: entry.displayName,
          platform: entry.platform,
          version: undefined,
          coreVersion: undefined,
          uiVersion: undefined,
          deviceFamily: undefined,
          modelIdentifier: undefined,
          remoteIp: entry.remoteIp,
          caps: [],
          commands: [],
          permissions: undefined,
        } satisfies NodeListNode,
      ]),
  );
  const connectedById = new Map(params.connected.map((node) => [node.nodeId, node]));
  const nodeIds = new Set<string>([...pairedById.keys(), ...connectedById.keys()]);

  const nodes = [...nodeIds].map((nodeId) => {
    const paired = pairedById.get(nodeId);
    const live = connectedById.get(nodeId);
    const caps = uniqueSortedStrings([...(live?.caps ?? paired?.caps ?? [])]);
    const commands = uniqueSortedStrings([...(live?.commands ?? paired?.commands ?? [])]);
    return {
      nodeId,
      displayName: live?.displayName ?? paired?.displayName,
      platform: live?.platform ?? paired?.platform,
      version: live?.version ?? paired?.version,
      coreVersion: live?.coreVersion ?? paired?.coreVersion,
      uiVersion: live?.uiVersion ?? paired?.uiVersion,
      deviceFamily: live?.deviceFamily ?? paired?.deviceFamily,
      modelIdentifier: live?.modelIdentifier ?? paired?.modelIdentifier,
      remoteIp: live?.remoteIp ?? paired?.remoteIp,
      caps,
      commands,
      pathEnv: live?.pathEnv,
      permissions: live?.permissions ?? paired?.permissions,
      connectedAtMs: live?.connectedAtMs,
      paired: Boolean(paired),
      connected: Boolean(live),
    } satisfies NodeListNode;
  });

  nodes.sort((a, b) => {
    if (a.connected !== b.connected) {
      return a.connected ? -1 : 1;
    }
    const an = (a.displayName ?? a.nodeId).toLowerCase();
    const bn = (b.displayName ?? b.nodeId).toLowerCase();
    if (an < bn) {
      return -1;
    }
    if (an > bn) {
      return 1;
    }
    return a.nodeId.localeCompare(b.nodeId);
  });

  return { nodes };
}
