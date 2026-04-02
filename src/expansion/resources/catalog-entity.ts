import { resolvePluginOwnershipState } from "./boundary.js";
import type { ConnectorResourceKind } from "./resource-taxonomy.js";
import type { PluginRecord } from "../../function/plugins/registry.js";

export type ConnectorCatalogEntityKind = ConnectorResourceKind;

export function classifyPluginCatalogEntity(
  plugin: PluginRecord,
): Exclude<ConnectorCatalogEntityKind, "skill"> {
  return resolvePluginOwnershipState(plugin);
}
