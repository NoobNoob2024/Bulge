import { createPluginRuntimeStore } from "bulge/plugin-sdk/compat";
import type { PluginRuntime } from "bulge/plugin-sdk/irc";

const { setRuntime: setIrcRuntime, getRuntime: getIrcRuntime } =
  createPluginRuntimeStore<PluginRuntime>("IRC runtime not initialized");
export { getIrcRuntime, setIrcRuntime };
