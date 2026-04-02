import type { GatewayBrowserClient } from "../../../../gateway.ts";
import type { ConnectorCatalogResult } from "../../../../types.ts";

export type ConnectorResourceCatalogState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  assistantSelectedId: string | null;
  assistantRoster: {
    defaultId?: string;
    agents?: Array<{ id: string }>;
  } | null;
  connectorCatalogLoading: boolean;
  connectorCatalogLoadingAgentId?: string | null;
  connectorCatalogError: string | null;
  connectorCatalogResult: ConnectorCatalogResult | null;
  connectorResourceBusyKey: string | null;
  connectorResourceMessages: Record<string, { kind: "success" | "error"; message: string }>;
};

function setConnectorResourceMessage(
  state: ConnectorResourceCatalogState,
  resourceId: string,
  message?: { kind: "success" | "error"; message: string },
) {
  const next = { ...state.connectorResourceMessages };
  if (message) {
    next[resourceId] = message;
  } else {
    delete next[resourceId];
  }
  state.connectorResourceMessages = next;
}

export async function loadConnectorResourceCatalog(
  state: ConnectorResourceCatalogState,
  agentId: string,
) {
  const resolvedAgentId = agentId.trim();
  if (!state.client || !state.connected || !resolvedAgentId) {
    return;
  }
  if (state.connectorCatalogLoading && state.connectorCatalogLoadingAgentId === resolvedAgentId) {
    return;
  }
  state.connectorCatalogLoading = true;
  state.connectorCatalogLoadingAgentId = resolvedAgentId;
  state.connectorCatalogError = null;
  state.connectorCatalogResult = null;
  try {
    const res = await state.client.request<ConnectorCatalogResult>("connector.catalog", {
      agentId: resolvedAgentId,
    });
    if (state.connectorCatalogLoadingAgentId !== resolvedAgentId) {
      return;
    }
    if (state.assistantSelectedId && state.assistantSelectedId !== resolvedAgentId) {
      return;
    }
    state.connectorCatalogResult = res;
  } catch (err) {
    if (state.connectorCatalogLoadingAgentId !== resolvedAgentId) {
      return;
    }
    if (state.assistantSelectedId && state.assistantSelectedId !== resolvedAgentId) {
      return;
    }
    state.connectorCatalogResult = null;
    state.connectorCatalogError = String(err);
  } finally {
    if (state.connectorCatalogLoadingAgentId === resolvedAgentId) {
      state.connectorCatalogLoadingAgentId = null;
      state.connectorCatalogLoading = false;
    }
  }
}

export async function installConnectorResource(
  state: ConnectorResourceCatalogState,
  agentId: string,
  resourceId: string,
  installMode?: "npm" | "local",
) {
  if (!state.client || !state.connected) {
    return;
  }
  state.connectorResourceBusyKey = resourceId;
  state.connectorCatalogError = null;
  try {
    const result = await state.client.request<{ message?: string }>("connector.install", {
      agentId,
      resourceId,
      installMode,
    });
    await loadConnectorResourceCatalog(state, agentId);
    setConnectorResourceMessage(state, resourceId, {
      kind: "success",
      message: result?.message ?? "Installed",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    state.connectorCatalogError = message;
    setConnectorResourceMessage(state, resourceId, {
      kind: "error",
      message,
    });
  } finally {
    state.connectorResourceBusyKey = null;
  }
}
