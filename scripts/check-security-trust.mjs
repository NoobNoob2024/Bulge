import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(repoRoot, "src", "core", "security-trust.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

let failed = false;

function fail(message) {
  console.error(`security-trust: ${message}`);
  failed = true;
}

for (const relative of manifest.coreSecurityContracts ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing core security contract '${relative}'`);
  }
}

for (const relative of manifest.retiredGatewayAuthzFiles ?? []) {
  if (existsSync(path.join(repoRoot, relative))) {
    fail(`retired gateway authz file returned: '${relative}'`);
  }
}

for (const relative of manifest.trustAnchors ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing trust anchor '${relative}'`);
  }
}

for (const relative of manifest.capabilityAnchors ?? []) {
  if (!existsSync(path.join(repoRoot, relative))) {
    fail(`missing capability anchor '${relative}'`);
  }
}

const docsPath = path.join(repoRoot, "docs", "concepts", "security-trust.md");
if (!existsSync(docsPath)) {
  fail("missing docs/concepts/security-trust.md");
}

if (failed) {
  process.exit(1);
}

console.log("security-trust: OK");
