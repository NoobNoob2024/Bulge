import { createPluginRuntimeStore } from "bulge/plugin-sdk/compat";
import type { PluginRuntime } from "bulge/plugin-sdk/mattermost";

const { setRuntime: setMattermostRuntime, getRuntime: getMattermostRuntime } =
  createPluginRuntimeStore<PluginRuntime>("Mattermost runtime not initialized");
export { getMattermostRuntime, setMattermostRuntime };
