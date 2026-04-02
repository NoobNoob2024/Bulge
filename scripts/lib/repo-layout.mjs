import path from "node:path";
import { writeTextFileIfChanged } from "../runtime-postbuild-shared.mjs";

export function resolveOpenClawRepoLayout(params = {}) {
  const repoRoot = path.resolve(params.cwd ?? params.repoRoot ?? process.cwd());
  const sourceRoot = repoRoot;
  const distRoot = path.join(repoRoot, "dist");
  const runtimeRoot = path.join(repoRoot, "dist-runtime");
  const extensionsRoot = path.join(repoRoot, "extensions");
  const appsRoot = path.join(repoRoot, "apps");

  return {
    repoRoot,
    sourceRoot,
    extensionsRoot,
    appsRoot,
    distRoot,
    distExtensionsRoot: path.join(distRoot, "extensions"),
    runtimeRoot,
    runtimeExtensionsRoot: path.join(runtimeRoot, "extensions"),
    buildLayoutPath: path.join(distRoot, "build-layout.json"),
    runtimeLayoutPath: path.join(runtimeRoot, "build-layout.json"),
  };
}

export function buildOpenClawLayoutManifest() {
  return {
    version: 1,
    source: {
      repoRoot: ".",
      extensionsRoot: "extensions",
      appsRoot: "apps",
    },
    build: {
      distRoot: "dist",
      bundledExtensionsRoot: "dist/extensions",
      buildLayoutPath: "dist/build-layout.json",
    },
    runtime: {
      runtimeRoot: "dist-runtime",
      runtimeExtensionsRoot: "dist-runtime/extensions",
      runtimeLayoutPath: "dist-runtime/build-layout.json",
      semantics: "runtime-overlay",
    },
    boundaries: {
      authoringExtensions: "extensions",
      bundledBuildArtifacts: "dist/extensions",
      runtimeOverlayArtifacts: "dist-runtime/extensions",
      appSources: "apps",
    },
  };
}

export function writeOpenClawLayoutManifest(params = {}) {
  const layout = resolveOpenClawRepoLayout(params);
  const manifest = buildOpenClawLayoutManifest(layout);
  writeTextFileIfChanged(layout.buildLayoutPath, `${JSON.stringify(manifest, null, 2)}\n`);
  if (params.includeRuntimeLayout !== false) {
    writeTextFileIfChanged(layout.runtimeLayoutPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  return { layout, manifest };
}
