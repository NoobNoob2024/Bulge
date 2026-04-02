import { channelTestExclude } from "./vitest.channel-paths.mjs";
import { createScopedVitestConfig } from "./vitest.scoped-config.ts";

const installableExtensionExclude = [
  "extensions/bluebubbles/**",
  "extensions/feishu/**",
  "extensions/googlechat/**",
  "extensions/line/**",
  "extensions/matrix/**",
  "extensions/mattermost/**",
  "extensions/memory-lancedb/**",
  "extensions/msteams/**",
  "extensions/nextcloud-talk/**",
  "extensions/nostr/**",
  "extensions/synology-chat/**",
  "extensions/tlon/**",
  "extensions/zalo/**",
  "extensions/zalouser/**",
];

export default createScopedVitestConfig(["extensions/**/*.test.ts"], {
  // Channel implementations live under extensions/ but are tested by
  // vitest.channels.config.ts (pnpm test:channels) which provides
  // the heavier mock scaffolding they need.
  exclude: [
    ...channelTestExclude.filter((pattern) => pattern.startsWith("extensions/")),
    ...installableExtensionExclude,
  ],
});
