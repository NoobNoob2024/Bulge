import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { resolveOpenClawPackageRootSync } from "../infra/openclaw-root.js";

export type PluginRuntimeKind = "src" | "dist";

export type PluginRuntimeGraph = {
  modulePath: string;
  packageRoot: string;
  runtimeKind: PluginRuntimeKind;
  runtimeModulePath: string;
  pluginSdkAliases: Record<string, string>;
};

export type LoaderModuleResolveParams = {
  modulePath?: string;
  argv1?: string;
  cwd?: string;
  moduleUrl?: string;
};

export function resolveLoaderModulePath(params: LoaderModuleResolveParams = {}): string {
  return params.modulePath ?? fileURLToPath(params.moduleUrl ?? import.meta.url);
}

export function resolveLoaderPackageRoot(
  params: LoaderModuleResolveParams & { modulePath: string },
): string | null {
  return resolveOpenClawPackageRootSync({
    cwd: params.cwd ?? path.dirname(params.modulePath),
    ...(params.argv1 ? { argv1: params.argv1 } : {}),
    ...(params.moduleUrl ? { moduleUrl: params.moduleUrl } : {}),
  });
}

export function resolvePluginRuntimeKind(params: { modulePath: string }): PluginRuntimeKind {
  const normalizedModulePath = params.modulePath.replace(/\\/g, "/");
  return normalizedModulePath.includes("/dist/") ? "dist" : "src";
}

export function resolvePluginLoaderContext(
  params: LoaderModuleResolveParams = {},
): { modulePath: string; packageRoot: string; runtimeKind: PluginRuntimeKind } | null {
  try {
    const modulePath = resolveLoaderModulePath(params);
    const packageRoot = resolveLoaderPackageRoot({ ...params, modulePath });
    if (!packageRoot) {
      return null;
    }
    return {
      modulePath,
      packageRoot,
      runtimeKind: resolvePluginRuntimeKind({
        modulePath,
      }),
    };
  } catch {
    return null;
  }
}

const cachedPluginSdkExportedSubpaths = new Map<string, string[]>();

export function listPluginSdkExportedSubpaths(params: LoaderModuleResolveParams = {}): string[] {
  const context = resolvePluginLoaderContext(params);
  if (!context) {
    return [];
  }
  const cached = cachedPluginSdkExportedSubpaths.get(context.packageRoot);
  if (cached) {
    return cached;
  }
  try {
    const pkgRaw = fs.readFileSync(path.join(context.packageRoot, "package.json"), "utf-8");
    const pkg = JSON.parse(pkgRaw) as { exports?: Record<string, unknown> };
    const subpaths = Object.keys(pkg.exports ?? {})
      .filter((key) => key.startsWith("./plugin-sdk/"))
      .map((key) => key.slice("./plugin-sdk/".length))
      .filter((subpath) => Boolean(subpath) && !subpath.includes("/"))
      .toSorted();
    cachedPluginSdkExportedSubpaths.set(context.packageRoot, subpaths);
    return subpaths;
  } catch {
    return [];
  }
}

function resolveGraphFile(
  context: { packageRoot: string; runtimeKind: PluginRuntimeKind },
  params: {
    srcFile: string;
    distFile: string;
    label: string;
    directory: "plugin-sdk" | "plugins/runtime";
  },
): string {
  const candidate =
    context.runtimeKind === "src"
      ? path.join(
          context.packageRoot,
          "src",
          ...(params.directory === "plugin-sdk" ? ["plugin-sdk"] : ["plugins", "runtime"]),
          params.srcFile,
        )
      : path.join(
          context.packageRoot,
          "dist",
          ...(params.directory === "plugin-sdk" ? ["plugin-sdk"] : ["plugins", "runtime"]),
          params.distFile,
        );
  if (!fs.existsSync(candidate)) {
    throw new Error(
      `plugin loader runtime graph missing ${params.label} for ${context.runtimeKind}: ${candidate}`,
    );
  }
  return candidate;
}

export function resolvePluginRuntimeGraph(
  params: LoaderModuleResolveParams = {},
): PluginRuntimeGraph | null {
  const context = resolvePluginLoaderContext(params);
  if (!context) {
    return null;
  }
  const pluginSdkAliases: Record<string, string> = {
    "bulge/plugin-sdk": resolveGraphFile(context, {
      srcFile: "root-alias.cjs",
      distFile: "root-alias.cjs",
      label: "plugin-sdk root alias",
      directory: "plugin-sdk",
    }),
  };
  for (const subpath of listPluginSdkExportedSubpaths(params)) {
    pluginSdkAliases[`bulge/plugin-sdk/${subpath}`] = resolveGraphFile(context, {
      srcFile: `${subpath}.ts`,
      distFile: `${subpath}.js`,
      label: `plugin-sdk subpath ${subpath}`,
      directory: "plugin-sdk",
    });
  }
  return {
    ...context,
    runtimeModulePath: resolveGraphFile(context, {
      srcFile: "index.ts",
      distFile: "index.js",
      label: "plugin runtime module",
      directory: "plugins/runtime",
    }),
    pluginSdkAliases,
  };
}

export function buildPluginLoaderJitiOptions(aliasMap: Record<string, string>) {
  return {
    interopDefault: true,
    tryNative: true,
    extensions: [".ts", ".tsx", ".mts", ".cts", ".mtsx", ".ctsx", ".js", ".mjs", ".cjs", ".json"],
    ...(Object.keys(aliasMap).length > 0 ? { alias: aliasMap } : {}),
  };
}

export function createPluginLoaderJiti(graph: PluginRuntimeGraph) {
  return createJiti(import.meta.url, buildPluginLoaderJitiOptions(graph.pluginSdkAliases));
}
