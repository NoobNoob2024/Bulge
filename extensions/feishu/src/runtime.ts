import { createPluginRuntimeStore } from "bulge/plugin-sdk/compat";
import type { PluginRuntime } from "bulge/plugin-sdk/feishu";

const { setRuntime: setFeishuRuntime, getRuntime: getFeishuRuntime } =
  createPluginRuntimeStore<PluginRuntime>("Feishu runtime not initialized");
export { getFeishuRuntime, setFeishuRuntime };
