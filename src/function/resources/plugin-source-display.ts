import path from "node:path";
import type { PluginArtifactBoundary } from "../../expansion/resources/boundary.js";
import { shortenHomeInString } from "../../utils.js";
import type { PluginSourceRoots } from "../../plugins/roots.js";
export { resolvePluginSourceRoots } from "../../plugins/roots.js";
export type { PluginSourceRoots } from "../../plugins/roots.js";

function tryRelative(root: string, filePath: string): string | null {
  const rel = path.relative(root, filePath);
  if (!rel || rel === ".") {
    return null;
  }
  if (rel === "..") {
    return null;
  }
  if (rel.startsWith(`..${path.sep}`) || rel.startsWith("../") || rel.startsWith("..\\")) {
    return null;
  }
  if (path.isAbsolute(rel)) {
    return null;
  }
  // Normalize to forward slashes for display (path.relative uses backslashes on Windows)
  return rel.replaceAll("\\", "/");
}

export function formatPluginSourceForTable(
  plugin: {
    source: string;
    artifactBoundary?: PluginArtifactBoundary;
  },
  roots: PluginSourceRoots,
): { value: string; rootKey?: keyof PluginSourceRoots } {
  const raw = plugin.source;

  if (
    (plugin.artifactBoundary === "bundled-core" ||
      plugin.artifactBoundary === "bundled-optional-pack") &&
    roots.stock
  ) {
    const rel = tryRelative(roots.stock, raw);
    if (rel) {
      return { value: `stock:${rel}`, rootKey: "stock" };
    }
  }
  if (plugin.artifactBoundary === "workspace-local" && roots.workspace) {
    const rel = tryRelative(roots.workspace, raw);
    if (rel) {
      return { value: `workspace:${rel}`, rootKey: "workspace" };
    }
  }
  if (plugin.artifactBoundary === "global-unmanaged" && roots.global) {
    const rel = tryRelative(roots.global, raw);
    if (rel) {
      return { value: `global:${rel}`, rootKey: "global" };
    }
  }

  // Keep this stable/pasteable; only ~-shorten.
  return { value: shortenHomeInString(raw) };
}
