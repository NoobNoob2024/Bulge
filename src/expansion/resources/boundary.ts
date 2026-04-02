import type { PluginInstallRecord } from "../../config/types.plugins.js";
import type { PluginManifestRecord } from "./manifest-registry.js";
import type { PluginRecord } from "../../function/plugins/registry.js";

export type PluginOwnershipState = "connector" | "provider" | "app" | "plugin-runtime";

export type PluginArtifactBoundary =
  | "bundled-core"
  | "bundled-optional-pack"
  | "workspace-local"
  | "config-local"
  | "installed-npm"
  | "installed-archive"
  | "installed-path"
  | "installed-marketplace"
  | "global-unmanaged";

export function resolvePluginOwnershipState(
  plugin: Pick<
    PluginRecord,
    | "channelIds"
    | "providerIds"
    | "speechProviderIds"
    | "mediaUnderstandingProviderIds"
    | "webSearchProviderIds"
    | "toolNames"
    | "services"
    | "commands"
    | "cliCommands"
    | "gatewayMethods"
    | "httpRoutes"
  >,
): PluginOwnershipState {
  if (plugin.channelIds.length > 0) {
    return "connector";
  }
  if (
    plugin.providerIds.length > 0 ||
    plugin.speechProviderIds.length > 0 ||
    plugin.mediaUnderstandingProviderIds.length > 0 ||
    plugin.webSearchProviderIds.length > 0
  ) {
    return "provider";
  }
  if (
    plugin.toolNames.length > 0 ||
    plugin.services.length > 0 ||
    plugin.commands.length > 0 ||
    plugin.cliCommands.length > 0 ||
    plugin.gatewayMethods.length > 0 ||
    plugin.httpRoutes > 0
  ) {
    return "app";
  }
  return "plugin-runtime";
}

export function resolvePluginArtifactBoundary(params: {
  plugin: Pick<PluginRecord, "origin">;
  install?: PluginInstallRecord;
}): PluginArtifactBoundary {
  if (params.plugin.origin === "bundled") {
    return params.install?.installKind === "optional-pack"
      ? "bundled-optional-pack"
      : "bundled-core";
  }
  if (params.plugin.origin === "workspace") {
    return "workspace-local";
  }
  if (params.plugin.origin === "config") {
    return "config-local";
  }
  if (params.install?.source === "npm") {
    return "installed-npm";
  }
  if (params.install?.source === "archive") {
    return "installed-archive";
  }
  if (params.install?.source === "path") {
    return "installed-path";
  }
  if (params.install?.source === "marketplace") {
    return "installed-marketplace";
  }
  return "global-unmanaged";
}

export function resolveManifestOwnershipState(
  plugin: Pick<PluginManifestRecord, "channels" | "providers"> & {
    speechProviderIds?: string[];
    mediaUnderstandingProviderIds?: string[];
    webSearchProviderIds?: string[];
  },
): PluginOwnershipState {
  if (plugin.channels.length > 0) {
    return "connector";
  }
  if (
    plugin.providers.length > 0 ||
    (plugin.speechProviderIds?.length ?? 0) > 0 ||
    (plugin.mediaUnderstandingProviderIds?.length ?? 0) > 0 ||
    (plugin.webSearchProviderIds?.length ?? 0) > 0
  ) {
    return "provider";
  }
  return "plugin-runtime";
}
