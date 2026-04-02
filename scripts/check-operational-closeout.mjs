import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(repoRoot, "src", "operational-closeout.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

let failed = false;

function fail(message) {
  console.error(`operational-closeout: ${message}`);
  failed = true;
}

for (const relative of manifest.requiredArtifacts ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing required artifact '${relative}'`);
  }
}

for (const relative of manifest.requiredSuites ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing required suite '${relative}'`);
  }
}

for (const relative of manifest.requiredChecks ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing required operational check input '${relative}'`);
  }
}

for (const relative of manifest.requiredDocs ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing required doc '${relative}'`);
  }
}

if (failed) {
  process.exit(1);
}

console.log("operational-closeout: OK");
