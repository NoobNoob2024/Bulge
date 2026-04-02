import path from "node:path";
import { pathToFileURL } from "node:url";
import { removePathIfExists } from "./runtime-postbuild-shared.mjs";

export function cleanBuildOutput(params = {}) {
  const repoRoot = params.cwd ?? params.repoRoot ?? process.cwd();
  removePathIfExists(path.join(repoRoot, "dist"));
  removePathIfExists(path.join(repoRoot, "dist-runtime"));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  cleanBuildOutput();
}
