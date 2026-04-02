import type { UiSettings } from "../../storage.ts";

type AppActionHost = {
  client?: { request: (method: string, params?: unknown) => Promise<unknown> } | null;
  settings: UiSettings;
  execApprovalQueue: Array<{ id: string }>;
  execApprovalBusy: boolean;
  execApprovalError: string | null;
  pendingGatewayUrl: string | null;
  pendingGatewayToken?: string | null;
  sidebarOpen: boolean;
  sidebarContent: string | null;
  sidebarError: string | null;
  sidebarCloseTimer: number | null;
  splitRatio: number;
  connect: () => void;
  applySettings: (next: UiSettings) => void;
};

export async function handleExecApprovalDecision(
  host: AppActionHost,
  decision: "allow-once" | "allow-always" | "deny",
) {
  const active = host.execApprovalQueue[0];
  if (!active || !host.client || host.execApprovalBusy) {
    return;
  }
  host.execApprovalBusy = true;
  host.execApprovalError = null;
  try {
    await host.client.request("exec.approval.resolve", {
      id: active.id,
      decision,
    });
    host.execApprovalQueue = host.execApprovalQueue.filter((entry) => entry.id !== active.id);
  } catch (err) {
    host.execApprovalError = `Exec approval failed: ${String(err)}`;
  } finally {
    host.execApprovalBusy = false;
  }
}

export function handleGatewayUrlConfirm(host: AppActionHost) {
  const nextGatewayUrl = host.pendingGatewayUrl;
  if (!nextGatewayUrl) {
    return;
  }
  const nextToken = host.pendingGatewayToken?.trim() || "";
  host.pendingGatewayUrl = null;
  host.pendingGatewayToken = null;
  host.applySettings({
    ...host.settings,
    gatewayUrl: nextGatewayUrl,
    token: nextToken,
  });
  host.connect();
}

export function handleGatewayUrlCancel(host: AppActionHost) {
  host.pendingGatewayUrl = null;
  host.pendingGatewayToken = null;
}

export function handleOpenSidebar(host: AppActionHost, content: string) {
  if (host.sidebarCloseTimer != null) {
    window.clearTimeout(host.sidebarCloseTimer);
    host.sidebarCloseTimer = null;
  }
  host.sidebarContent = content;
  host.sidebarError = null;
  host.sidebarOpen = true;
}

export function handleCloseSidebar(host: AppActionHost) {
  host.sidebarOpen = false;
  if (host.sidebarCloseTimer != null) {
    window.clearTimeout(host.sidebarCloseTimer);
  }
  host.sidebarCloseTimer = window.setTimeout(() => {
    if (host.sidebarOpen) {
      return;
    }
    host.sidebarContent = null;
    host.sidebarError = null;
    host.sidebarCloseTimer = null;
  }, 200);
}

export function handleSplitRatioChange(host: AppActionHost, ratio: number) {
  const newRatio = Math.max(0.4, Math.min(0.7, ratio));
  host.splitRatio = newRatio;
  host.applySettings({ ...host.settings, splitRatio: newRatio });
}
