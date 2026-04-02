import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(repoRoot, "src", "core", "runtime-boundaries.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

let failed = false;

function fail(message) {
  console.error(`runtime-boundaries: ${message}`);
  failed = true;
}

for (const relative of manifest.coreTantherContracts ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing Tanther core contract '${relative}'`);
  }
}

for (const relative of manifest.gnuAutoRuntimeRoots ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing runtime root '${relative}'`);
  }
}

for (const relative of manifest.retiredInfraAuthorityFiles ?? []) {
  if (existsSync(path.join(repoRoot, relative))) {
    fail(`retired infra authority file returned: '${relative}'`);
  }
}

for (const relative of manifest.failClosedAnchors ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing fail-closed anchor '${relative}'`);
  }
}

const docsPath = path.join(repoRoot, "docs", "concepts", "runtime-boundaries.md");
if (!existsSync(docsPath)) {
  fail("missing docs/concepts/runtime-boundaries.md");
}

if (failed) {
  process.exit(1);
}

console.log("runtime-boundaries: OK");
