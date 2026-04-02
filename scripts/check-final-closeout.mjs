import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(repoRoot, "src", "final-closeout.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

let failed = false;

function fail(message) {
  console.error(`final-closeout: ${message}`);
  failed = true;
}

for (const relative of manifest.retiredFiles ?? []) {
  if (existsSync(path.join(repoRoot, relative))) {
    fail(`retired file returned: '${relative}'`);
  }
}

for (const relative of manifest.requiredDocs ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing required doc '${relative}'`);
  }
}

const cliDir = path.join(repoRoot, "src", "cli");
for (const entryName of manifest.retiredCliEntryNames ?? []) {
  const candidate = path.join(cliDir, `${entryName}.ts`);
  if (existsSync(candidate)) {
    fail(`legacy CLI entry returned: 'src/cli/${entryName}.ts'`);
  }
}

const sourceLayoutPath = path.join(repoRoot, "src", "source-layout.json");
if (!existsSync(sourceLayoutPath)) {
  fail("missing src/source-layout.json");
}

const shellBoundariesPath = path.join(repoRoot, "src", "gnu-interact", "shell-boundaries.json");
if (!existsSync(shellBoundariesPath)) {
  fail("missing src/gnu-interact/shell-boundaries.json");
}

const testSuitesPath = path.join(repoRoot, "test", "suites", "final-migration.json");
if (!existsSync(testSuitesPath)) {
  fail("missing test/suites/final-migration.json");
}

if (failed) {
  process.exit(1);
}

console.log("final-closeout: OK");
