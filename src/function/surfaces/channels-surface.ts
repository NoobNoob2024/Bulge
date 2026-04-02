import {
  type ChannelId,
  getChannelPlugin,
  listChannelPlugins,
  normalizeChannelId,
} from "../../channels/plugins/index.js";
import type { ChannelPlugin } from "../../channels/plugins/types.js";
import type { OpenClawConfig } from "../../config/config.js";
import { loadConfig, readConfigFileSnapshot } from "../../config/config.js";
import { DEFAULT_ACCOUNT_ID } from "../../core/routing/session-key.js";
import { defaultRuntime } from "../../runtime.js";
import type { GatewayRequestContext } from "../../gateway/server-methods/types.js";
import { buildConnectChannelsStatus } from "./connect-channels.js";

export type ChannelLogoutPayload = {
  channel: ChannelId;
  accountId: string;
  cleared: boolean;
  [key: string]: unknown;
};

export async function logoutChannelAccount(params: {
  channelId: ChannelId;
  accountId?: string | null;
  cfg: OpenClawConfig;
  context: GatewayRequestContext;
  plugin: ChannelPlugin;
}): Promise<ChannelLogoutPayload> {
  const resolvedAccountId =
    params.accountId?.trim() ||
    params.plugin.config.defaultAccountId?.(params.cfg) ||
    params.plugin.config.listAccountIds(params.cfg)[0] ||
    DEFAULT_ACCOUNT_ID;
  const account = params.plugin.config.resolveAccount(params.cfg, resolvedAccountId);
  await params.context.stopChannel(params.channelId, resolvedAccountId);
  const result = await params.plugin.gateway?.logoutAccount?.({
    cfg: params.cfg,
    accountId: resolvedAccountId,
    account,
    runtime: defaultRuntime,
  });
  if (!result) {
    throw new Error(`Channel ${params.channelId} does not support logout`);
  }
  const cleared = Boolean(result.cleared);
  const loggedOut = typeof result.loggedOut === "boolean" ? result.loggedOut : cleared;
  if (loggedOut) {
    params.context.markChannelLoggedOut(params.channelId, true, resolvedAccountId);
  }
  return {
    channel: params.channelId,
    accountId: resolvedAccountId,
    ...result,
    cleared,
  };
}

export async function buildChannelsStatus(params: {
  probe?: boolean;
  timeoutMs?: number;
  context: GatewayRequestContext;
}) {
  const probe = params.probe === true;
  const timeoutMs =
    typeof params.timeoutMs === "number" ? Math.max(1000, params.timeoutMs) : 10_000;
  return await buildConnectChannelsStatus({
    cfg: loadConfig(),
    runtime: params.context.getRuntimeSnapshot(),
    plugins: listChannelPlugins(),
    probe,
    timeoutMs,
  });
}

export async function buildChannelsLogout(params: {
  channel: unknown;
  accountId?: unknown;
  context: GatewayRequestContext;
}) {
  const channelId =
    typeof params.channel === "string" ? normalizeChannelId(params.channel) : null;
  if (!channelId) {
    throw new Error("invalid channels.logout channel");
  }
  const plugin = getChannelPlugin(channelId);
  if (!plugin?.gateway?.logoutAccount) {
    throw new Error(`channel ${channelId} does not support logout`);
  }
  const accountId = typeof params.accountId === "string" ? params.accountId.trim() : undefined;
  const snapshot = await readConfigFileSnapshot();
  if (!snapshot.valid) {
    throw new Error("config invalid; fix it before logging out");
  }
  return await logoutChannelAccount({
    channelId,
    accountId,
    cfg: snapshot.config ?? {},
    context: params.context,
    plugin,
  });
}

