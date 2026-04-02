import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveBundledPluginsDir } from "./bundled-dir.js";

const tempDirs: string[] = [];
const originalCwd = process.cwd();
const originalBundledDir = process.env.BULGE_BUNDLED_PLUGINS_DIR;

function makeRepoRoot(prefix: string): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(repoRoot);
  return repoRoot;
}

afterEach(() => {
  process.chdir(originalCwd);
  if (originalBundledDir === undefined) {
    delete process.env.BULGE_BUNDLED_PLUGINS_DIR;
  } else {
    process.env.BULGE_BUNDLED_PLUGINS_DIR = originalBundledDir;
  }
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("resolveBundledPluginsDir", () => {
  it("prefers the staged runtime bundled plugin tree from the package root", () => {
    const repoRoot = makeRepoRoot("bulge-bundled-dir-runtime-");
    fs.mkdirSync(path.join(repoRoot, "dist-runtime", "extensions"), { recursive: true });
    fs.mkdirSync(path.join(repoRoot, "dist", "extensions"), { recursive: true });
    fs.writeFileSync(
      path.join(repoRoot, "package.json"),
      `${JSON.stringify({ name: "bulge" }, null, 2)}\n`,
      "utf8",
    );

    process.chdir(repoRoot);

    expect(fs.realpathSync(resolveBundledPluginsDir() ?? "")).toBe(
      fs.realpathSync(path.join(repoRoot, "dist-runtime", "extensions")),
    );
  });

  it("prefers source extensions when the staged bundled trees are incomplete", () => {
    const repoRoot = makeRepoRoot("bulge-bundled-dir-source-");
    fs.mkdirSync(path.join(repoRoot, "dist-runtime", "extensions", "imessage"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(repoRoot, "dist", "extensions", "imessage"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(repoRoot, "extensions", "imessage"), { recursive: true });
    fs.mkdirSync(path.join(repoRoot, "extensions", "msteams"), { recursive: true });
    fs.writeFileSync(
      path.join(repoRoot, "package.json"),
      `${JSON.stringify({ name: "bulge" }, null, 2)}\n`,
      "utf8",
    );

    process.chdir(repoRoot);

    expect(fs.realpathSync(resolveBundledPluginsDir() ?? "")).toBe(
      fs.realpathSync(path.join(repoRoot, "extensions")),
    );
  });
});
