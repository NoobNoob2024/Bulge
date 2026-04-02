import fs from "node:fs";
import path from "node:path";
import type { OpenClawConfig } from "../../config/config.js";
import type { OptionalPackCatalogEntry } from "../../expansion/resources/optional-pack-catalog.js";
import { enablePluginInConfig } from "../../plugins/enable.js";
import { installPluginFromNpmSpec } from "../plugins/install.js";
import {
  buildNpmResolutionInstallFields,
  buildOptionalPackInstallFields,
  recordPluginInstall,
} from "../../plugins/installs.js";

export type ConnectorInstallChoice = "npm" | "local";

export type ConnectorInstallResult =
  | {
      ok: true;
      config: OpenClawConfig;
      pluginId: string;
      mode: ConnectorInstallChoice;
      message: string;
    }
  | {
      ok: false;
      config: OpenClawConfig;
      pluginId: string;
      error: string;
    };

function resolveLocalPackPath(entry: OptionalPackCatalogEntry, workspaceDir?: string): string | null {
  const raw = entry.install.localPath?.trim();
  if (!raw) {
    return null;
  }
  const candidates = new Set<string>([
    path.resolve(process.cwd(), raw),
    ...(workspaceDir ? [path.resolve(workspaceDir, raw)] : []),
  ]);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export async function installConnectorCatalogResource(params: {
  cfg: OpenClawConfig;
  entry: OptionalPackCatalogEntry;
  workspaceDir?: string;
  mode?: ConnectorInstallChoice;
}): Promise<ConnectorInstallResult> {
  const desiredMode = params.mode ?? params.entry.install.defaultChoice;
  const baseConfig: OpenClawConfig = {
    ...params.cfg,
    plugins: {
      ...params.cfg.plugins,
      load: {
        paths: [...(params.cfg.plugins?.load?.paths ?? [])],
      },
    },
  };

  if (desiredMode === "local") {
    const localPath = resolveLocalPackPath(params.entry, params.workspaceDir);
    if (!localPath) {
      return {
        ok: false,
        config: params.cfg,
        pluginId: params.entry.pluginId,
        error: `local optional pack path unavailable for ${params.entry.pluginId}`,
      };
    }
    let next: OpenClawConfig = {
      ...baseConfig,
      plugins: {
        ...baseConfig.plugins,
        load: {
          ...baseConfig.plugins?.load,
          paths: Array.from(new Set([...(baseConfig.plugins?.load?.paths ?? []), localPath])),
        },
      },
    };
    next = enablePluginInConfig(next, params.entry.pluginId).config;
    next = recordPluginInstall(next, {
      pluginId: params.entry.pluginId,
      source: "path",
      sourcePath: localPath,
      installPath: localPath,
      ...buildOptionalPackInstallFields({
        optionalPack: params.entry.install,
        mode: "local",
      }),
    });
    return {
      ok: true,
      config: next,
      pluginId: params.entry.pluginId,
      mode: "local",
      message: `Installed ${params.entry.label} from local pack path`,
    };
  }

  const result = await installPluginFromNpmSpec({
    spec: params.entry.install.npmSpec,
  });
  if (!result.ok) {
    return {
      ok: false,
      config: params.cfg,
      pluginId: params.entry.pluginId,
      error: result.error,
    };
  }
  if (result.pluginId !== params.entry.pluginId) {
    return {
      ok: false,
      config: params.cfg,
      pluginId: params.entry.pluginId,
      error: `plugin id mismatch: expected ${params.entry.pluginId}, got ${result.pluginId}`,
    };
  }
  let next = enablePluginInConfig(baseConfig, result.pluginId).config;
  next = recordPluginInstall(next, {
    pluginId: result.pluginId,
    source: "npm",
    spec: params.entry.install.npmSpec,
    installPath: result.targetDir,
    version: result.version,
    ...buildNpmResolutionInstallFields(result.npmResolution),
    ...buildOptionalPackInstallFields({
      optionalPack: params.entry.install,
      mode: "npm",
    }),
  });
  return {
    ok: true,
    config: next,
    pluginId: result.pluginId,
    mode: "npm",
    message: `Installed ${params.entry.label} from npm`,
  };
}
