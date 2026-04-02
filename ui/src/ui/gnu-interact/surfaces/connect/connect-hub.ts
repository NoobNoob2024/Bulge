import { html } from "lit";
import type { DevicePairingList } from "./controllers/devices.ts";
import type { ChannelAccountSnapshot, ChannelsStatusSnapshot } from "../../../types.ts";
import {
  renderHubErrorStack,
  renderHubHero,
  renderHubSectionHeader,
  renderHubSpotlightGrid,
} from "../../shared/hub-layout.ts";

type ConnectHubProps = {
  connectChannelsLoading: boolean;
  connectChannelsSnapshot: ChannelsStatusSnapshot | null;
  connectChannelsError: string | null;
  connectNodesLoading: boolean;
  connectNodes: Array<Record<string, unknown>>;
  devicesLoading: boolean;
  devicesList: DevicePairingList | null;
  devicesError: string | null;
  onRefreshChannels: () => void;
  onRefreshNodes: () => void;
  onRefreshDevices: () => void;
  onDeviceApprove: (requestId: string) => void;
  onDeviceReject: (requestId: string) => void;
};

function scrollToSection(sectionId: string) {
  requestAnimationFrame(() => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function countConnectedAccounts(snapshot: ChannelsStatusSnapshot | null) {
  if (!snapshot) {
    return 0;
  }
  return Object.values(snapshot.channelAccounts ?? {})
    .flat()
    .filter((account) => account.connected).length;
}

function countConfiguredAccounts(snapshot: ChannelsStatusSnapshot | null) {
  if (!snapshot) {
    return 0;
  }
  return Object.values(snapshot.channelAccounts ?? {}).flat().length;
}

function flattenAccounts(snapshot: ChannelsStatusSnapshot | null): Array<{
  channelId: string;
  label: string;
  account: ChannelAccountSnapshot;
}> {
  if (!snapshot) {
    return [];
  }
  const entries: Array<{ channelId: string; label: string; account: ChannelAccountSnapshot }> = [];
  for (const channelId of snapshot.channelOrder ?? []) {
    const label = snapshot.channelLabels?.[channelId] ?? channelId;
    const accounts = snapshot.channelAccounts?.[channelId] ?? [];
    for (const account of accounts) {
      entries.push({ channelId, label, account });
    }
  }
  return entries;
}

function summarizeNode(node: Record<string, unknown>) {
  const nodeId =
    typeof node.id === "string" ? node.id : typeof node.nodeId === "string" ? node.nodeId : "node";
  const label =
    typeof node.label === "string"
      ? node.label
      : typeof node.name === "string"
        ? node.name
        : nodeId;
  const online =
    typeof node.online === "boolean"
      ? node.online
      : typeof node.connected === "boolean"
        ? node.connected
        : null;
  return { nodeId, label, online };
}

export function renderConnectHub(props: ConnectHubProps) {
  const paired = props.devicesList?.paired ?? [];
  const pending = props.devicesList?.pending ?? [];
  const channelAccounts = flattenAccounts(props.connectChannelsSnapshot).slice(0, 8);
  const nodeRows = props.connectNodes.map(summarizeNode).slice(0, 8);
  const connectedChannels = countConnectedAccounts(props.connectChannelsSnapshot);
  const configuredChannels = countConfiguredAccounts(props.connectChannelsSnapshot);

  return html`
    ${renderHubHero({
      eyebrow: "Live attachment",
      tone: "connect",
      title: "Connect",
      subtitle: "Only the live attachment surface stays here: devices, nodes, and channels.",
      actions: [
        {
          label: "Devices",
          disabled: props.devicesLoading,
          onClick: () => {
            props.onRefreshDevices();
            scrollToSection("connect-devices");
          },
        },
        {
          label: "Nodes",
          disabled: props.connectNodesLoading,
          onClick: () => {
            props.onRefreshNodes();
            scrollToSection("connect-nodes");
          },
        },
        {
          label: "Channels",
          disabled: props.connectChannelsLoading,
          onClick: () => {
            props.onRefreshChannels();
            scrollToSection("connect-channels");
          },
        },
      ],
      metrics: [
        { label: "Paired devices", value: paired.length },
        { label: "Pending approvals", value: pending.length },
        { label: "Live nodes", value: props.connectNodes.length },
        {
          label: "Connected channels",
          value: connectedChannels,
          detail: `${configuredChannels} configured`,
        },
      ],
    })}
    ${renderHubSpotlightGrid([
      {
        label: "Device trust",
        value: pending.length,
        detail: pending.length > 0 ? "Pairing requests need a decision here." : "No device approvals are waiting.",
        tone: pending.length > 0 ? "warn" : "ok",
      },
      {
        label: "Node attachment",
        value: props.connectNodes.length,
        detail: props.connectNodes.length > 0 ? "Execution companions are attached." : "No companion nodes are currently attached.",
        tone: props.connectNodes.length > 0 ? "accent" : "warn",
      },
      {
        label: "Channel live state",
        value: connectedChannels,
        detail:
          configuredChannels > 0
            ? `${configuredChannels} configured accounts tracked here.`
            : "No live channel accounts are attached yet.",
        tone: connectedChannels > 0 ? "ok" : "warn",
      },
    ])}

    ${renderHubErrorStack([props.devicesError, props.connectChannelsError])}

    <section class="card" id="connect-devices">
      ${renderHubSectionHeader({
        title: "Pending device approvals",
        subtitle: "Approve or reject new browser/device attachment requests.",
        action: {
          label: props.devicesLoading ? "Loading…" : "Refresh",
          disabled: props.devicesLoading,
          onClick: props.onRefreshDevices,
        },
      })}
      <div class="list" style="margin-top: 16px;">
        ${
          pending.length === 0
            ? html`
                <div class="muted">No pending device pairing requests.</div>
              `
            : pending.map(
                (entry) => html`
                  <div class="list-item">
                    <div class="list-main">
                      <div class="list-title">${entry.displayName || entry.deviceId || entry.requestId}</div>
                      <div class="list-sub">${entry.role || "operator"} · ${entry.deviceId || "unknown-device"}</div>
                    </div>
                    <div class="row" style="gap: 8px;">
                      <button class="btn primary" @click=${() => props.onDeviceApprove(entry.requestId)}>Approve</button>
                      <button class="btn" @click=${() => props.onDeviceReject(entry.requestId)}>Reject</button>
                    </div>
                  </div>
                `,
              )
        }
      </div>
    </section>

    <section class="card" id="connect-nodes">
      ${renderHubSectionHeader({
        title: "Nodes",
        subtitle: "Connected execution nodes and companion hosts.",
        action: {
          label: props.connectNodesLoading ? "Loading…" : "Refresh",
          disabled: props.connectNodesLoading,
          onClick: props.onRefreshNodes,
        },
      })}
      <div class="list" style="margin-top: 16px;">
        ${
          nodeRows.length === 0
            ? html`
                <div class="muted">No nodes connected.</div>
              `
            : nodeRows.map(
                (node) => html`
                  <div class="list-item">
                    <div class="list-main">
                      <div class="list-title">${node.label}</div>
                      <div class="list-sub mono">${node.nodeId}</div>
                    </div>
                    <div class="list-meta">
                      <span class="agent-pill ${node.online ? "" : "agent-pill--danger"}">
                        ${node.online == null ? "unknown" : node.online ? "online" : "offline"}
                      </span>
                    </div>
                  </div>
                `,
              )
        }
      </div>
    </section>

    <section class="card" id="connect-channels">
      ${renderHubSectionHeader({
        title: "Channels",
        subtitle: "Read-only attachment status for active channel accounts.",
        action: {
          label: props.connectChannelsLoading ? "Loading…" : "Refresh",
          disabled: props.connectChannelsLoading,
          onClick: props.onRefreshChannels,
        },
      })}
      <div class="list" style="margin-top: 16px;">
        ${
          channelAccounts.length === 0
            ? html`
                <div class="muted">No channel accounts configured.</div>
              `
            : channelAccounts.map(
                ({ label, account }) => html`
                  <div class="list-item">
                    <div class="list-main">
                      <div class="list-title">${label}</div>
                      <div class="list-sub">${account.name || account.accountId || "unnamed-account"}</div>
                    </div>
                    <div class="list-meta">
                      <span class="agent-pill ${account.connected ? "" : "agent-pill--danger"}">
                        ${account.connected ? "connected" : account.configured ? "configured" : "not ready"}
                      </span>
                    </div>
                  </div>
                `,
              )
        }
      </div>
    </section>
  `;
}
