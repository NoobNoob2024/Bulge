import { createEmptyPluginRegistry, type PluginRegistry } from "../../../function/plugins/registry.js";

export const createTestRegistry = (overrides: Partial<PluginRegistry> = {}): PluginRegistry => {
  const merged = { ...createEmptyPluginRegistry(), ...overrides };
  return {
    ...merged,
    gatewayHandlers: merged.gatewayHandlers ?? {},
    httpRoutes: merged.httpRoutes ?? [],
  };
};
