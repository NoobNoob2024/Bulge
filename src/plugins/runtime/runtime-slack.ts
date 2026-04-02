import type { PluginRuntimeChannel } from "./types-channel.js";

let runtimeSlackOpsPromise: Promise<
  typeof import("../../../extensions/slack/src/directory-live.js") &
    typeof import("../../../extensions/slack/src/index.js") &
    typeof import("../../../extensions/slack/src/probe.js") &
    typeof import("../../../extensions/slack/src/resolve-channels.js") &
    typeof import("../../../extensions/slack/src/resolve-users.js") &
    typeof import("../../../extensions/slack/src/send.js") &
    typeof import("../../agents/tools/slack-actions.js")
> | null = null;

function loadRuntimeSlackOps() {
  runtimeSlackOpsPromise ??= Promise.all([
    import("../../../extensions/slack/src/directory-live.js"),
    import("../../../extensions/slack/src/index.js"),
    import("../../../extensions/slack/src/probe.js"),
    import("../../../extensions/slack/src/resolve-channels.js"),
    import("../../../extensions/slack/src/resolve-users.js"),
    import("../../../extensions/slack/src/send.js"),
    import("../../agents/tools/slack-actions.js"),
  ]).then(([directoryLive, index, probe, channels, users, send, actions]) => ({
    ...directoryLive,
    ...index,
    ...probe,
    ...channels,
    ...users,
    ...send,
    ...actions,
  }));
  return runtimeSlackOpsPromise;
}

const listDirectoryGroupsLiveLazy: PluginRuntimeChannel["slack"]["listDirectoryGroupsLive"] =
  async (...args) => {
    const { listSlackDirectoryGroupsLive } = await loadRuntimeSlackOps();
    return listSlackDirectoryGroupsLive(...args);
  };

const listDirectoryPeersLiveLazy: PluginRuntimeChannel["slack"]["listDirectoryPeersLive"] = async (
  ...args
) => {
  const { listSlackDirectoryPeersLive } = await loadRuntimeSlackOps();
  return listSlackDirectoryPeersLive(...args);
};

const probeSlackLazy: PluginRuntimeChannel["slack"]["probeSlack"] = async (...args) => {
  const { probeSlack } = await loadRuntimeSlackOps();
  return probeSlack(...args);
};

const resolveChannelAllowlistLazy: PluginRuntimeChannel["slack"]["resolveChannelAllowlist"] =
  async (...args) => {
    const { resolveSlackChannelAllowlist } = await loadRuntimeSlackOps();
    return resolveSlackChannelAllowlist(...args);
  };

const resolveUserAllowlistLazy: PluginRuntimeChannel["slack"]["resolveUserAllowlist"] = async (
  ...args
) => {
  const { resolveSlackUserAllowlist } = await loadRuntimeSlackOps();
  return resolveSlackUserAllowlist(...args);
};

const sendMessageSlackLazy: PluginRuntimeChannel["slack"]["sendMessageSlack"] = async (...args) => {
  const { sendMessageSlack } = await loadRuntimeSlackOps();
  return sendMessageSlack(...args);
};

const monitorSlackProviderLazy: PluginRuntimeChannel["slack"]["monitorSlackProvider"] = async (
  ...args
) => {
  const { monitorSlackProvider } = await loadRuntimeSlackOps();
  return monitorSlackProvider(...args);
};

const handleSlackActionLazy: PluginRuntimeChannel["slack"]["handleSlackAction"] = async (
  ...args
) => {
  const { handleSlackAction } = await loadRuntimeSlackOps();
  return handleSlackAction(...args);
};

export function createRuntimeSlack(): PluginRuntimeChannel["slack"] {
  return {
    listDirectoryGroupsLive: listDirectoryGroupsLiveLazy,
    listDirectoryPeersLive: listDirectoryPeersLiveLazy,
    probeSlack: probeSlackLazy,
    resolveChannelAllowlist: resolveChannelAllowlistLazy,
    resolveUserAllowlist: resolveUserAllowlistLazy,
    sendMessageSlack: sendMessageSlackLazy,
    monitorSlackProvider: monitorSlackProviderLazy,
    handleSlackAction: handleSlackActionLazy,
  };
}
