import { createPluginRuntimeStore } from "bulge/plugin-sdk/compat";
import type { PluginRuntime } from "bulge/plugin-sdk/twitch";

const { setRuntime: setTwitchRuntime, getRuntime: getTwitchRuntime } =
  createPluginRuntimeStore<PluginRuntime>("Twitch runtime not initialized");
export { getTwitchRuntime, setTwitchRuntime };
