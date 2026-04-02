import { describe, expect, test } from "vitest";
import type { OpenClawConfig } from "../../config/config.js";
import type { ChannelRuntimeSnapshot } from "../../gateway/server-channels.js";
import { createChannelTestPluginBase } from "../../test-utils/channel-plugins.ts";
import { buildConnectChannelsStatus } from "./connect-channels.js";

describe("buildConnectChannelsStatus", () => {
  test("builds channel surface payload from plugins, runtime, and ui catalog", async () => {
    const cfg = {} as OpenClawConfig;
    const runtime = {
      channels: {
        telegram: {
          accountId: "default",
          connected: true,
        },
      },
      channelAccounts: {
        telegram: {
          default: {
            accountId: "default",
            connected: true,
          },
        },
      },
    } as ChannelRuntimeSnapshot;
    const telegram = {
      ...createChannelTestPluginBase({
        id: "telegram",
        label: "Telegram",
        config: {
          listAccountIds: () => ["default"],
          resolveAccount: () => ({ configured: true }),
          isConfigured: async () => true,
        },
      }),
      status: {
        buildAccountSnapshot: async () => ({
          accountId: "default",
          configured: true,
          connected: true,
        }),
        buildChannelSummary: async () => ({
          configured: true,
          connected: true,
        }),
      },
    };

    const payload = await buildConnectChannelsStatus({
      cfg,
      runtime,
      plugins: [telegram],
      probe: false,
      timeoutMs: 2_000,
    });

    expect(payload.channelOrder).toEqual(["telegram"]);
    expect(payload.channelLabels.telegram).toBe("Telegram");
    expect(payload.channelDefaultAccountId.telegram).toBe("default");
    expect(payload.channelAccounts.telegram).toHaveLength(1);
    expect(payload.channels.telegram).toEqual({
      configured: true,
      connected: true,
    });
  });
});
