import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(repoRoot, "src", "gnu-interact", "shell-boundaries.json");
const sourceLayoutPath = path.join(repoRoot, "src", "source-layout.json");
const docsPath = path.join(repoRoot, "docs", "concepts", "openclaw-shell.md");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const sourceLayout = JSON.parse(readFileSync(sourceLayoutPath, "utf8"));
const directories = sourceLayout.directories ?? {};

let failed = false;

function fail(message) {
  console.error(`shell-boundaries: ${message}`);
  failed = true;
}

if (!existsSync(docsPath)) {
  fail("missing docs/concepts/openclaw-shell.md");
}

for (const relative of manifest.shellRoots ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing shell root '${relative}'`);
  }
}

for (const relative of manifest.authorityBridges ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing authority bridge '${relative}'`);
  }
}

for (const relative of [
  ...(manifest.surfaceContracts ?? []),
  ...(manifest.expansionContracts ?? []),
  ...(manifest.automationContracts ?? []),
]) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing contract root '${relative}'`);
  }
}

for (const topLevel of ["gateway", "browser", "cli", "commands", "interactive", "tui", "docs", "canvas-host", "media"]) {
  const entry = directories[topLevel];
  if (!entry) {
    fail(`source-layout.json does not declare '${topLevel}'`);
    continue;
  }
  if (entry.layer !== "gnu-interact") {
    fail(`'${topLevel}' is expected to belong to gnu-interact, got '${entry.layer}'`);
  }
}

if (failed) {
  process.exit(1);
}

console.log("shell-boundaries: OK");
