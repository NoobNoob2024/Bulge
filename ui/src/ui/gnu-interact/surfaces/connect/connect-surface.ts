import type { AppViewState } from "../../shell/app-view-state.ts";
import { loadConnectChannelAttachments } from "./controllers/connect-channels.ts";
import { loadConnectNodeAttachments } from "./controllers/connect-nodes.ts";
import {
  approveConnectDevicePairing,
  loadConnectDevices,
  rejectConnectDevicePairing,
} from "./controllers/devices.ts";
import { renderConnectHub } from "./connect-hub.ts";

export function renderConnectSurface(state: AppViewState) {
  return renderConnectHub({
    connectChannelsLoading: state.connectChannelsLoading,
    connectChannelsSnapshot: state.connectChannelsSnapshot,
    connectChannelsError: state.connectChannelsError,
    connectNodesLoading: state.connectNodesLoading,
    connectNodes: state.connectNodes,
    devicesLoading: state.devicesLoading,
    devicesList: state.devicesList,
    devicesError: state.devicesError,
    onRefreshChannels: () => loadConnectChannelAttachments(state, true),
    onRefreshNodes: () => loadConnectNodeAttachments(state),
    onRefreshDevices: () => loadConnectDevices(state),
    onDeviceApprove: (requestId) => approveConnectDevicePairing(state, requestId),
    onDeviceReject: (requestId) => rejectConnectDevicePairing(state, requestId),
  });
}
