import { buildChannelUiCatalog, type ChannelUiMetaEntry } from "../../channels/plugins/catalog.js";
import { resolveChannelDefaultAccountId } from "../../channels/plugins/helpers.js";
import type { ChannelId, ChannelPlugin } from "../../channels/plugins/types.js";
import { buildChannelAccountSnapshot } from "../../channels/plugins/status.js";
import type { ChannelAccountSnapshot } from "../../channels/plugins/types.js";
import type { OpenClawConfig } from "../../config/config.js";
import type { ChannelRuntimeSnapshot } from "../../gateway/server-channels.js";
import { getChannelActivity } from "../../infra/channel-activity.js";
import { DEFAULT_ACCOUNT_ID } from "../../core/routing/session-key.js";

export type ChannelsStatusSnapshot = {
  ts: number;
  channelOrder: string[];
  channelLabels: Record<string, string>;
  channelDetailLabels?: Record<string, string>;
  channelSystemImages?: Record<string, string>;
  channelMeta?: ChannelUiMetaEntry[];
  channels: Record<string, unknown>;
  channelAccounts: Record<string, ChannelAccountSnapshot[]>;
  channelDefaultAccountId: Record<string, string>;
};

function isAccountEnabled<ResolvedAccount>(
  plugin: ChannelPlugin<ResolvedAccount>,
  account: unknown,
  cfg: OpenClawConfig,
) {
  return plugin.config.isEnabled
    ? plugin.config.isEnabled(account as ResolvedAccount, cfg)
    : !account ||
        typeof account !== "object" ||
        (account as { enabled?: boolean }).enabled !== false;
}

function resolveRuntimeSnapshot(
  runtime: ChannelRuntimeSnapshot,
  channelId: ChannelId,
  accountId: string,
  defaultAccountId: string,
): ChannelAccountSnapshot | undefined {
  const accounts = runtime.channelAccounts[channelId];
  const defaultRuntime = runtime.channels[channelId];
  return accounts?.[accountId] ?? (accountId === defaultAccountId ? defaultRuntime : undefined);
}

export async function buildConnectChannelsStatus(params: {
  cfg: OpenClawConfig;
  runtime: ChannelRuntimeSnapshot;
  plugins: ChannelPlugin[];
  probe: boolean;
  timeoutMs: number;
}): Promise<ChannelsStatusSnapshot> {
  const pluginMap = new Map<ChannelId, ChannelPlugin>(
    params.plugins.map((plugin) => [plugin.id, plugin]),
  );

  const buildChannelAccounts = async (channelId: ChannelId) => {
    const plugin = pluginMap.get(channelId);
    if (!plugin) {
      return {
        accounts: [] as ChannelAccountSnapshot[],
        defaultAccountId: DEFAULT_ACCOUNT_ID,
        defaultAccount: undefined as ChannelAccountSnapshot | undefined,
        resolvedAccounts: {} as Record<string, unknown>,
      };
    }

    const accountIds = plugin.config.listAccountIds(params.cfg);
    const defaultAccountId = resolveChannelDefaultAccountId({
      plugin,
      cfg: params.cfg,
      accountIds,
    });
    const accounts: ChannelAccountSnapshot[] = [];
    const resolvedAccounts: Record<string, unknown> = {};

    for (const accountId of accountIds) {
      const account = plugin.config.resolveAccount(params.cfg, accountId);
      const enabled = isAccountEnabled(plugin, account, params.cfg);
      resolvedAccounts[accountId] = account;
      let probeResult: unknown;
      let lastProbeAt: number | null = null;
      if (params.probe && enabled && plugin.status?.probeAccount) {
        let configured = true;
        if (plugin.config.isConfigured) {
          configured = await plugin.config.isConfigured(account, params.cfg);
        }
        if (configured) {
          probeResult = await plugin.status.probeAccount({
            account,
            timeoutMs: params.timeoutMs,
            cfg: params.cfg,
          });
          lastProbeAt = Date.now();
        }
      }

      let auditResult: unknown;
      if (params.probe && enabled && plugin.status?.auditAccount) {
        let configured = true;
        if (plugin.config.isConfigured) {
          configured = await plugin.config.isConfigured(account, params.cfg);
        }
        if (configured) {
          auditResult = await plugin.status.auditAccount({
            account,
            timeoutMs: params.timeoutMs,
            cfg: params.cfg,
            probe: probeResult,
          });
        }
      }

      const runtimeSnapshot = resolveRuntimeSnapshot(
        params.runtime,
        channelId,
        accountId,
        defaultAccountId,
      );
      const snapshot = await buildChannelAccountSnapshot({
        plugin,
        cfg: params.cfg,
        accountId,
        runtime: runtimeSnapshot,
        probe: probeResult,
        audit: auditResult,
      });
      if (lastProbeAt) {
        snapshot.lastProbeAt = lastProbeAt;
      }
      const activity = getChannelActivity({
        channel: channelId as never,
        accountId,
      });
      if (snapshot.lastInboundAt == null) {
        snapshot.lastInboundAt = activity.inboundAt;
      }
      if (snapshot.lastOutboundAt == null) {
        snapshot.lastOutboundAt = activity.outboundAt;
      }
      accounts.push(snapshot);
    }

    const defaultAccount =
      accounts.find((entry) => entry.accountId === defaultAccountId) ?? accounts[0];
    return { accounts, defaultAccountId, defaultAccount, resolvedAccounts };
  };

  const uiCatalog = buildChannelUiCatalog(params.plugins);
  const payload: ChannelsStatusSnapshot = {
    ts: Date.now(),
    channelOrder: uiCatalog.order,
    channelLabels: uiCatalog.labels,
    channelDetailLabels: uiCatalog.detailLabels,
    channelSystemImages: uiCatalog.systemImages,
    channelMeta: uiCatalog.entries,
    channels: {},
    channelAccounts: {},
    channelDefaultAccountId: {},
  };

  for (const plugin of params.plugins) {
    const { accounts, defaultAccountId, defaultAccount, resolvedAccounts } =
      await buildChannelAccounts(plugin.id);
    const fallbackAccount =
      resolvedAccounts[defaultAccountId] ?? plugin.config.resolveAccount(params.cfg, defaultAccountId);
    const summary = plugin.status?.buildChannelSummary
      ? await plugin.status.buildChannelSummary({
          account: fallbackAccount,
          cfg: params.cfg,
          defaultAccountId,
          snapshot:
            defaultAccount ??
            ({
              accountId: defaultAccountId,
            } as ChannelAccountSnapshot),
        })
      : {
          configured: defaultAccount?.configured ?? false,
        };
    payload.channels[plugin.id] = summary;
    payload.channelAccounts[plugin.id] = accounts;
    payload.channelDefaultAccountId[plugin.id] = defaultAccountId;
  }

  return payload;
}
