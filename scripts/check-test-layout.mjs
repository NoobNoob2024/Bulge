import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const suites = [
  "layer-core",
  "layer-function",
  "layer-expansion",
  "layer-gnu-auto",
  "layer-gnu-interact",
  "gateway-bind-required",
  "final-migration",
  "operational-closeout",
];

let failed = false;

for (const name of suites) {
  const suitePath = path.join(repoRoot, "test", "suites", `${name}.json`);
  if (!existsSync(suitePath)) {
    console.error(`test-layout: missing suite file ${suitePath}`);
    failed = true;
    continue;
  }
  const suite = JSON.parse(readFileSync(suitePath, "utf8"));
  if (!Array.isArray(suite.steps) || suite.steps.length === 0) {
    console.error(`test-layout: suite ${name} has no steps`);
    failed = true;
    continue;
  }
  for (const [index, step] of suite.steps.entries()) {
    const cwd = path.resolve(repoRoot, step.cwd ?? ".");
    if (!existsSync(cwd)) {
      console.error(`test-layout: suite ${name} step ${index} has missing cwd ${step.cwd}`);
      failed = true;
    }
    if (!Array.isArray(step.files) || step.files.length === 0) {
      console.error(`test-layout: suite ${name} step ${index} has no files`);
      failed = true;
    }
  }
}

if (failed) {
  process.exit(1);
}

console.log("test-layout: OK");
