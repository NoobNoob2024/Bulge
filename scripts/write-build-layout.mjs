import { pathToFileURL } from "node:url";
import { writeOpenClawLayoutManifest } from "./lib/repo-layout.mjs";

export function writeBuildLayout(params = {}) {
  return writeOpenClawLayoutManifest({ ...params, includeRuntimeLayout: false });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeBuildLayout();
}
