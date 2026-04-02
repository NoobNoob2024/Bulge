import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const srcRoot = path.join(repoRoot, "src");
const docsSourceLayout = path.join(repoRoot, "docs", "concepts", "source-layout.md");
const manifestPath = path.join(srcRoot, "source-layout.json");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const validLayers = new Set(["core", "function", "expansion", "gnu-auto", "gnu-interact"]);

function fail(message) {
  console.error(`source-layout: ${message}`);
  process.exitCode = 1;
}

if (!statSync(docsSourceLayout).isFile()) {
  fail("missing docs/concepts/source-layout.md");
}

const canonicalRoots = Object.keys(manifest.canonicalRoots ?? {});
const directories = manifest.directories ?? {};
const declared = new Set(Object.keys(directories));

for (const root of canonicalRoots) {
  if (!validLayers.has(root)) {
    fail(`invalid canonical root '${root}'`);
    continue;
  }
  const rootPath = path.join(srcRoot, root);
  try {
    if (!statSync(rootPath).isDirectory()) {
      fail(`canonical root '${root}' is not a directory`);
    }
  } catch {
    fail(`missing canonical root '${root}'`);
  }
}

const actualTopLevelDirs = readdirSync(srcRoot)
  .filter((entry) => !entry.startsWith("."))
  .filter((entry) => statSync(path.join(srcRoot, entry)).isDirectory());

for (const name of actualTopLevelDirs) {
  if (!declared.has(name)) {
    fail(`top-level source directory '${name}' is not declared in src/source-layout.json`);
  }
}

for (const [name, entry] of Object.entries(directories)) {
  if (!validLayers.has(entry.layer)) {
    fail(`directory '${name}' has invalid layer '${entry.layer}'`);
  }
  const dirPath = path.join(srcRoot, name);
  const targetPath = typeof entry.target === "string" ? path.join(srcRoot, entry.target) : null;
  try {
    if (statSync(dirPath).isDirectory()) {
      continue;
    }
  } catch {
    // fall through to target handling
  }
  if (targetPath) {
    try {
      if (statSync(targetPath).isDirectory()) {
        continue;
      }
    } catch {
      // fall through to failure
    }
  }
  fail(`declared directory '${name}' does not exist on disk (nor at target '${entry.target ?? "<none>"}')`);
}

if (process.exitCode) {
  process.exit(process.exitCode);
}

console.log("source-layout: OK");
