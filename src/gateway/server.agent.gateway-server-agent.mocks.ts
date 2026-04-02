import { vi } from "vitest";
import { createEmptyPluginRegistry, type PluginRegistry } from "../function/plugins/registry.js";
import { setActivePluginRegistry } from "../gnu-auto/plugins/runtime.js";

export const registryState: { registry: PluginRegistry } = {
  registry: createEmptyPluginRegistry(),
};

export function setRegistry(registry: PluginRegistry) {
  registryState.registry = registry;
  setActivePluginRegistry(registry);
}

vi.mock("./server-plugins.js", async () => {
  const { setActivePluginRegistry } = await import("../gnu-auto/plugins/runtime.js");
  return {
    loadGatewayPlugins: (params: { baseMethods: string[] }) => {
      setActivePluginRegistry(registryState.registry);
      return {
        pluginRegistry: registryState.registry,
        gatewayMethods: params.baseMethods ?? [],
      };
    },
    getLoadedGatewayPluginRegistry: () => registryState.registry,
    // server.impl.ts sets a fallback context before dispatch; tests only need the symbol to exist.
    setFallbackGatewayContext: vi.fn(),
  };
});
