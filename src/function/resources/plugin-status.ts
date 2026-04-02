import {
  resolveAgentDir,
  resolveAgentWorkspaceDir,
  resolveDefaultAgentId,
} from "../../agents/agent-scope.js";
import { resolveDefaultAgentWorkspaceDir } from "../../agents/workspace.js";
import { loadConfig } from "../../config/config.js";
import { createSubsystemLogger } from "../../logging/subsystem.js";
import { normalizePluginsConfig, resolveTrustState } from "../../plugins/config-state.js";
import {
  resolvePluginLifecycleStatus,
  type PluginLifecycleStatus,
} from "../../plugins/lifecycle.js";
import { loadOpenClawPlugins } from "../../gnu-auto/plugins/loader.js";
import { createPluginLoaderLogger } from "../../plugins/logger.js";
import { loadPluginManifestRegistry } from "../../expansion/resources/manifest-registry.js";
import type { PluginRecord, PluginRegistry } from "../plugins/registry.js";

export type PluginStatusRecord = PluginRecord & {
  lifecycle: PluginLifecycleStatus;
};

export type PluginStatusReport = Omit<PluginRegistry, "plugins"> & {
  plugins: PluginStatusRecord[];
  agentId: string;
  agentDir?: string;
  workspaceDir?: string;
};

const log = createSubsystemLogger("plugins");

export function buildPluginStatusReport(params?: {
  config?: ReturnType<typeof loadConfig>;
  workspaceDir?: string;
  /** Use an explicit env when plugin roots should resolve independently from process.env. */
  env?: NodeJS.ProcessEnv;
}): PluginStatusReport {
  const config = params?.config ?? loadConfig();
  const agentId = resolveDefaultAgentId(config);
  const agentDir = resolveAgentDir(config, agentId);
  const workspaceDir = params?.workspaceDir
    ? params.workspaceDir
    : (resolveAgentWorkspaceDir(config, agentId) ?? resolveDefaultAgentWorkspaceDir());

  const registry = loadOpenClawPlugins({
    config,
    workspaceDir,
    env: params?.env,
    logger: createPluginLoaderLogger(log),
  });
  const manifestRegistry = loadPluginManifestRegistry({
    config,
    workspaceDir,
    env: params?.env,
  });
  const normalizedPlugins = normalizePluginsConfig(config.plugins);
  const manifestById = new Map(
    manifestRegistry.plugins.map((plugin) => [plugin.id, plugin] as const),
  );

  return {
    ...registry,
    plugins: registry.plugins.map((plugin) => ({
      ...plugin,
      lifecycle: resolvePluginLifecycleStatus({
        plugin: {
          ...plugin,
          providers: manifestById.get(plugin.id)?.providers ?? [],
          providerAuthChoices: manifestById.get(plugin.id)?.providerAuthChoices,
          providerAuthEnvVars: manifestById.get(plugin.id)?.providerAuthEnvVars,
        },
        cfg: config,
        agentDir,
        install: config.plugins?.installs?.[plugin.id],
        trustState: resolveTrustState({
          id: plugin.id,
          origin: plugin.origin,
          format: plugin.format,
          config: normalizedPlugins,
          rootConfig: config,
        }).trusted
          ? "trusted"
          : "untrusted",
      }),
    })),
    agentId,
    agentDir,
    workspaceDir,
  };
}
