import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(repoRoot, "src", "core", "cross-cutting.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

let failed = false;

function fail(message) {
  console.error(`cross-cutting: ${message}`);
  failed = true;
}

for (const relative of manifest.physicalRoots ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing physical root '${relative}'`);
  }
}

for (const relative of manifest.retiredTopLevelRoots ?? []) {
  if (existsSync(path.join(repoRoot, relative))) {
    fail(`retired top-level root returned: '${relative}'`);
  }
}

const sourceLayoutPath = path.join(repoRoot, "src", "source-layout.json");
const sourceLayout = JSON.parse(readFileSync(sourceLayoutPath, "utf8"));
const directories = sourceLayout.directories ?? {};

for (const name of ["shared", "routing", "types"]) {
  const entry = directories[name];
  if (!entry) {
    fail(`source-layout.json does not declare '${name}'`);
    continue;
  }
  if (entry.layer !== "core") {
    fail(`'${name}' must belong to core, got '${entry.layer}'`);
  }
  if (entry.target !== `core/${name}`) {
    fail(`'${name}' target must be 'core/${name}', got '${entry.target}'`);
  }
}

const docsPath = path.join(repoRoot, "docs", "concepts", "cross-cutting.md");
if (!existsSync(docsPath)) {
  fail("missing docs/concepts/cross-cutting.md");
}

if (failed) {
  process.exit(1);
}

console.log("cross-cutting: OK");
