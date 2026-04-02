import { createPluginRuntimeStore } from "bulge/plugin-sdk/compat";
import type { PluginRuntime } from "bulge/plugin-sdk/nostr";

const { setRuntime: setNostrRuntime, getRuntime: getNostrRuntime } =
  createPluginRuntimeStore<PluginRuntime>("Nostr runtime not initialized");
export { getNostrRuntime, setNostrRuntime };
