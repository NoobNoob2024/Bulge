import type { GatewayBrowserClient } from "../../../../gateway.ts";
import { ChannelsStatusSnapshot } from "../../../../types.ts";

export type ConnectChannelAttachmentState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  connectChannelsLoading: boolean;
  connectChannelsSnapshot: ChannelsStatusSnapshot | null;
  connectChannelsError: string | null;
  connectChannelsLastSuccess: number | null;
};

export async function loadConnectChannelAttachments(
  state: ConnectChannelAttachmentState,
  probe: boolean,
) {
  if (!state.client || !state.connected) {
    return;
  }
  if (state.connectChannelsLoading) {
    return;
  }
  state.connectChannelsLoading = true;
  state.connectChannelsError = null;
  try {
    const res = await state.client.request<ChannelsStatusSnapshot | null>("channels.status", {
      probe,
      timeoutMs: 8000,
    });
    state.connectChannelsSnapshot = res;
    state.connectChannelsLastSuccess = Date.now();
  } catch (err) {
    state.connectChannelsError = String(err);
  } finally {
    state.connectChannelsLoading = false;
  }
}
