import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  resolveManifestOwnershipState,
  type PluginOwnershipState,
} from "./boundary.js";
import { normalizeOptionalPackManifest, type OptionalPackManifest } from "./optional-pack.js";
import { getPackageManifestMetadata, loadPluginManifest, type PackageManifest } from "../../plugins/manifest.js";

export type OptionalPackCatalogEntry = {
  pluginId: string;
  label: string;
  description: string;
  ownershipState: PluginOwnershipState;
  channels: string[];
  providers: string[];
  install: OptionalPackManifest;
};

function safeReadJson<T>(filePath: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function classifyOwnership(params: {
  channels: string[];
  providers: string[];
  kind?: string;
}): PluginOwnershipState {
  if (params.channels.length > 0) {
    return "connector";
  }
  if (params.providers.length > 0) {
    return "provider";
  }
  if (params.kind === "app" || params.kind === "tool") {
    return "app";
  }
  return "plugin-runtime";
}

export function buildOptionalPackCatalogFromSource(params: {
  extensionsRoot: string;
}): OptionalPackCatalogEntry[] {
  const root = path.resolve(params.extensionsRoot);
  if (!fs.existsSync(root)) {
    return [];
  }

  const entries = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const packagePath = path.join(root, entry.name, "package.json");
      const packageJson = safeReadJson<PackageManifest>(packagePath) ?? undefined;
      const packageMetadata = getPackageManifestMetadata(packageJson);
      const install = normalizeOptionalPackManifest(packageMetadata?.install);
      if (!packageJson || !install) {
        return [];
      }
      const manifestResult = loadPluginManifest(path.join(root, entry.name));
      if (!manifestResult.ok) {
        return [];
      }
      const manifest = manifestResult.manifest;
      const channels = manifest.channels ?? [];
      const providers = manifest.providers ?? [];
      const ownershipState =
        channels.length > 0 || providers.length > 0
          ? resolveManifestOwnershipState({
              channels,
              providers,
            })
          : classifyOwnership({
              channels,
              providers,
              kind: manifest.kind,
            });
      const label =
        packageMetadata?.channel?.label?.trim() ||
        manifest.name?.trim() ||
        packageJson.name?.replace(/^@bulge\//, "").trim() ||
        manifest.id;
      const description =
        manifest.description?.trim() || packageJson.description?.trim() || "Optional runtime pack";
      return [
        {
          pluginId: manifest.id,
          label,
          description,
          ownershipState,
          channels,
          providers,
          install,
        } satisfies OptionalPackCatalogEntry,
      ];
    });

  return entries.toSorted((a, b) => a.pluginId.localeCompare(b.pluginId));
}

function resolveCatalogCandidatePaths(): string[] {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  return [
    path.resolve(process.cwd(), "dist/optional-pack-catalog.json"),
    path.resolve(moduleDir, "../../optional-pack-catalog.json"),
    path.resolve(moduleDir, "../../../dist/optional-pack-catalog.json"),
  ];
}

export function loadOptionalPackCatalog(): OptionalPackCatalogEntry[] {
  for (const candidate of resolveCatalogCandidatePaths()) {
    const parsed = safeReadJson<OptionalPackCatalogEntry[]>(candidate);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  }
  return buildOptionalPackCatalogFromSource({
    extensionsRoot: path.resolve(process.cwd(), "extensions"),
  });
}
