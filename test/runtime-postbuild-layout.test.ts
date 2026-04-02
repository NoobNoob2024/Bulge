import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runRuntimePostBuild } from "../scripts/runtime-postbuild.mjs";
import { writeBuildLayout } from "../scripts/write-build-layout.mjs";

const tempDirs: string[] = [];

function makeRepoRoot(prefix: string): string {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(repoRoot);
  return repoRoot;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("runRuntimePostBuild layout manifest", () => {
  it("writes only the core build layout manifest during base build", () => {
    const repoRoot = makeRepoRoot("bulge-build-layout-");

    writeBuildLayout({ repoRoot });

    expect(fs.existsSync(path.join(repoRoot, "dist", "build-layout.json"))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, "dist-runtime", "build-layout.json"))).toBe(false);
  });

  it("writes canonical build/runtime layout manifests during runtime postbuild", () => {
    const repoRoot = makeRepoRoot("bulge-runtime-postbuild-layout-");
    const pluginDir = path.join(repoRoot, "extensions", "diffs");
    const distPluginDir = path.join(repoRoot, "dist", "extensions", "diffs");

    fs.mkdirSync(pluginDir, { recursive: true });
    fs.mkdirSync(distPluginDir, { recursive: true });
    fs.writeFileSync(
      path.join(pluginDir, "bulge.plugin.json"),
      JSON.stringify({ id: "diffs", configSchema: { type: "object" } }, null, 2),
      "utf8",
    );
    fs.writeFileSync(
      path.join(pluginDir, "package.json"),
      JSON.stringify(
        { name: "@bulge/diffs", bulge: { extensions: ["./index.ts"] } },
        null,
        2,
      ),
      "utf8",
    );
    fs.writeFileSync(
      path.join(distPluginDir, "package.json"),
      JSON.stringify(
        { name: "@bulge/diffs", bulge: { extensions: ["./index.js"] } },
        null,
        2,
      ),
      "utf8",
    );
    fs.writeFileSync(path.join(distPluginDir, "bulge.plugin.json"), "{}\n", "utf8");
    fs.writeFileSync(path.join(distPluginDir, "index.js"), "export default {};\n", "utf8");

    runRuntimePostBuild({ repoRoot });

    const distLayout = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "dist", "build-layout.json"), "utf8"),
    ) as { build: { bundledExtensionsRoot: string }; runtime: { runtimeExtensionsRoot: string } };
    const runtimeLayout = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "dist-runtime", "build-layout.json"), "utf8"),
    ) as { build: { bundledExtensionsRoot: string }; runtime: { runtimeExtensionsRoot: string } };

    expect(distLayout.build.bundledExtensionsRoot).toBe("dist/extensions");
    expect(distLayout.runtime.runtimeExtensionsRoot).toBe("dist-runtime/extensions");
    expect(runtimeLayout.build.bundledExtensionsRoot).toBe("dist/extensions");
    expect(runtimeLayout.runtime.runtimeExtensionsRoot).toBe("dist-runtime/extensions");
  });
});
