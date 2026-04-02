import type { GatewayBrowserClient } from "../../../../gateway.ts";

export type ConnectNodeAttachmentState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  connectNodesLoading: boolean;
  connectNodes: Array<Record<string, unknown>>;
  lastError: string | null;
};

export async function loadConnectNodeAttachments(
  state: ConnectNodeAttachmentState,
  opts?: { quiet?: boolean },
) {
  if (!state.client || !state.connected) {
    return;
  }
  if (state.connectNodesLoading) {
    return;
  }
  state.connectNodesLoading = true;
  if (!opts?.quiet) {
    state.lastError = null;
  }
  try {
    const res = await state.client.request<{ nodes?: Record<string, unknown> }>("node.list", {});
    state.connectNodes = Array.isArray(res.nodes) ? res.nodes : [];
  } catch (err) {
    if (!opts?.quiet) {
      state.lastError = String(err);
    }
  } finally {
    state.connectNodesLoading = false;
  }
}
