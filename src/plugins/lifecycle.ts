import {
  loadAuthProfileStoreForSecretsRuntime,
  resolveAuthProfileOrder,
} from "../agents/auth-profiles.js";
import type { OpenClawConfig } from "../config/config.js";
import type { PluginInstallRecord } from "../config/types.plugins.js";
import {
  resolvePluginArtifactBoundary,
  resolvePluginOwnershipState,
  type PluginArtifactBoundary,
  type PluginOwnershipState,
} from "../expansion/resources/boundary.js";
import type { PluginManifestRecord } from "../expansion/resources/manifest-registry.js";
import type { PluginRecord } from "../function/plugins/registry.js";

export type PluginInstallState = "not-installed" | "installed";
export type PluginActivationState = "enabled" | "disabled";
export type PluginTrustState = "trusted" | "untrusted";
export type PluginAuthorizationState = "not-applicable" | "authorized" | "unauthorized";
export type PluginRuntimeState = "loaded" | "inactive" | "error";
export type PluginInstallSourceState =
  | "bundled"
  | "workspace"
  | "config"
  | "npm"
  | "archive"
  | "path"
  | "marketplace"
  | "global";
export type PluginInstallKindState = "bundled" | "standard" | "optional-pack";

export type PluginLifecycleStatus = {
  installState: PluginInstallState;
  activationState: PluginActivationState;
  trustState: PluginTrustState;
  authorizationState: PluginAuthorizationState;
  runtimeState: PluginRuntimeState;
  ownershipState: PluginOwnershipState;
  artifactBoundary: PluginArtifactBoundary;
  installSource: PluginInstallSourceState;
  installKind: PluginInstallKindState;
  optionalPack: boolean;
};

function resolveInstallSourceState(params: {
  plugin: Pick<PluginRecord, "origin">;
  install?: PluginInstallRecord;
}): PluginInstallSourceState {
  if (params.plugin.origin === "bundled") {
    return "bundled";
  }
  if (params.plugin.origin === "workspace") {
    return "workspace";
  }
  if (params.plugin.origin === "config") {
    return "config";
  }
  if (params.install?.source === "npm") {
    return "npm";
  }
  if (params.install?.source === "archive") {
    return "archive";
  }
  if (params.install?.source === "path") {
    return "path";
  }
  if (params.install?.source === "marketplace") {
    return "marketplace";
  }
  return "global";
}

function resolveInstallKindState(params: {
  plugin: Pick<PluginRecord, "origin">;
  install?: PluginInstallRecord;
}): PluginInstallKindState {
  if (params.plugin.origin === "bundled") {
    return "bundled";
  }
  if (params.install?.installKind === "optional-pack") {
    return "optional-pack";
  }
  return "standard";
}

function requiresAuthorization(
  plugin: Pick<PluginManifestRecord, "providers" | "providerAuthChoices" | "providerAuthEnvVars">,
): boolean {
  if (plugin.providers.length > 0) {
    return true;
  }
  if ((plugin.providerAuthChoices?.length ?? 0) > 0) {
    return true;
  }
  return Object.keys(plugin.providerAuthEnvVars ?? {}).length > 0;
}

function resolveAuthorizationState(params: {
  plugin: Pick<PluginManifestRecord, "providers" | "providerAuthChoices" | "providerAuthEnvVars">;
  cfg: OpenClawConfig;
  agentDir?: string;
}): PluginAuthorizationState {
  if (!requiresAuthorization(params.plugin)) {
    return "not-applicable";
  }
  const store = loadAuthProfileStoreForSecretsRuntime(params.agentDir);
  const providerIds = new Set<string>([
    ...params.plugin.providers,
    ...((params.plugin.providerAuthChoices ?? []).map((choice) => choice.provider) ?? []),
    ...Object.keys(params.plugin.providerAuthEnvVars ?? {}),
  ]);
  for (const providerId of providerIds) {
    if (
      resolveAuthProfileOrder({
        cfg: params.cfg,
        store,
        provider: providerId,
      }).length > 0
    ) {
      return "authorized";
    }
  }
  return "unauthorized";
}

export function resolvePluginLifecycleStatus(params: {
  plugin: PluginRecord &
    Pick<PluginManifestRecord, "providers" | "providerAuthChoices" | "providerAuthEnvVars">;
  cfg: OpenClawConfig;
  agentDir?: string;
  install?: PluginInstallRecord;
  trustState?: PluginTrustState;
}): PluginLifecycleStatus {
  const installSource = resolveInstallSourceState({
    plugin: params.plugin,
    install: params.install,
  });
  const installKind = resolveInstallKindState({
    plugin: params.plugin,
    install: params.install,
  });
  return {
    installState:
      params.plugin.origin === "bundled" || params.install || params.plugin.rootDir
        ? "installed"
        : "not-installed",
    activationState: params.plugin.enabled ? "enabled" : "disabled",
    trustState: params.trustState ?? "untrusted",
    authorizationState: resolveAuthorizationState({
      plugin: params.plugin,
      cfg: params.cfg,
      agentDir: params.agentDir,
    }),
    runtimeState:
      params.plugin.status === "loaded"
        ? "loaded"
        : params.plugin.status === "error"
          ? "error"
          : "inactive",
    ownershipState: resolvePluginOwnershipState(params.plugin),
    artifactBoundary: resolvePluginArtifactBoundary({
      plugin: params.plugin,
      install: params.install,
    }),
    installSource,
    installKind,
    optionalPack: installKind === "optional-pack",
  };
}
