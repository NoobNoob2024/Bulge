import { observeTopbar, scheduleChatScroll } from "./app-scroll.ts";
import {
  applySettingsFromUrl,
  attachThemeListener,
  detachThemeListener,
  inferBasePath,
  syncTabWithLocation,
  syncThemeWithSettings,
} from "./app-settings.ts";
import { loadConnectNodeAttachments } from "../surfaces/connect/controllers/connect-nodes.ts";
import { loadControlUiBootstrapConfig } from "../shared/control-ui-bootstrap.ts";
import { connectGateway } from "./gateway-connection.ts";
import type { Tab } from "../../navigation.ts";

type BootstrapHost = {
  basePath: string;
  client?: { stop: () => void } | null;
  connectGeneration: number;
  connected?: boolean;
  tab: Tab;
  assistantName: string;
  assistantAvatar: string | null;
  assistantAgentId: string | null;
  serverVersion: string | null;
  chatHasAutoScrolled: boolean;
  chatManualRefreshInFlight: boolean;
  chatLoading: boolean;
  chatMessages: unknown[];
  chatToolMessages: unknown[];
  chatStream: string | null;
  connectNodesPollInterval: number | null;
  popStateHandler: () => void;
  topbarObserver: ResizeObserver | null;
};

function startConnectNodesPolling(host: BootstrapHost) {
  if (host.connectNodesPollInterval != null) {
    return;
  }
  host.connectNodesPollInterval = window.setInterval(
    () =>
      void loadConnectNodeAttachments(
        host as unknown as Parameters<typeof loadConnectNodeAttachments>[0],
        {
          quiet: true,
        },
      ),
    5000,
  );
}

function stopConnectNodesPolling(host: BootstrapHost) {
  if (host.connectNodesPollInterval == null) {
    return;
  }
  clearInterval(host.connectNodesPollInterval);
  host.connectNodesPollInterval = null;
}

export function handleConnected(host: BootstrapHost) {
  const connectGeneration = ++host.connectGeneration;
  host.basePath = inferBasePath();
  applySettingsFromUrl(host as unknown as Parameters<typeof applySettingsFromUrl>[0]);
  const bootstrapReady = loadControlUiBootstrapConfig(host);
  syncTabWithLocation(host as unknown as Parameters<typeof syncTabWithLocation>[0], true);
  syncThemeWithSettings(host as unknown as Parameters<typeof syncThemeWithSettings>[0]);
  attachThemeListener(host as unknown as Parameters<typeof attachThemeListener>[0]);
  window.addEventListener("popstate", host.popStateHandler);
  void bootstrapReady.finally(() => {
    if (host.connectGeneration !== connectGeneration) {
      return;
    }
    connectGateway(host as unknown as Parameters<typeof connectGateway>[0]);
  });
  startConnectNodesPolling(host as unknown as Parameters<typeof startConnectNodesPolling>[0]);
}

export function handleFirstUpdated(host: BootstrapHost) {
  observeTopbar(host as unknown as Parameters<typeof observeTopbar>[0]);
}

export function handleDisconnected(host: BootstrapHost) {
  host.connectGeneration += 1;
  window.removeEventListener("popstate", host.popStateHandler);
  stopConnectNodesPolling(host as unknown as Parameters<typeof stopConnectNodesPolling>[0]);
  host.client?.stop();
  host.client = null;
  host.connected = false;
  detachThemeListener(host as unknown as Parameters<typeof detachThemeListener>[0]);
  host.topbarObserver?.disconnect();
  host.topbarObserver = null;
}

export function handleUpdated(host: BootstrapHost, changed: Map<PropertyKey, unknown>) {
  if (host.tab === "chat" && host.chatManualRefreshInFlight) {
    return;
  }
  if (
    host.tab === "chat" &&
    (changed.has("chatMessages") ||
      changed.has("chatToolMessages") ||
      changed.has("chatStream") ||
      changed.has("chatLoading") ||
      changed.has("tab"))
  ) {
    const forcedByTab = changed.has("tab");
    const forcedByLoad =
      changed.has("chatLoading") && changed.get("chatLoading") === true && !host.chatLoading;
    const previousStream = changed.get("chatStream") as string | null | undefined;
    const streamJustStarted =
      changed.has("chatStream") &&
      (previousStream === null || previousStream === undefined) &&
      typeof host.chatStream === "string";
    scheduleChatScroll(
      host as unknown as Parameters<typeof scheduleChatScroll>[0],
      forcedByTab || forcedByLoad || streamJustStarted || !host.chatHasAutoScrolled,
    );
  }
}
