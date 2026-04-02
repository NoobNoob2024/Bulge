import { readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const repoRoot = path.resolve(import.meta.dirname, "..");
const suiteName = process.argv[2];

if (!suiteName) {
  console.error("usage: node scripts/run-test-suite.mjs <suite-name>");
  process.exit(1);
}

const suitePath = path.join(repoRoot, "test", "suites", `${suiteName}.json`);
const suite = JSON.parse(readFileSync(suitePath, "utf8"));

for (const step of suite.steps ?? []) {
  const cwd = path.resolve(repoRoot, step.cwd ?? ".");
  const files = Array.isArray(step.files) ? step.files : [];
  if (files.length === 0) {
    continue;
  }
  const result = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", ...files, "--reporter=dot"],
    {
      cwd,
      stdio: "inherit",
      env: process.env,
    },
  );
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
