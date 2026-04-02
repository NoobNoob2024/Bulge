import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

type MockCandidate = {
  origin: "bundled";
  rootDir: string;
  source: string;
  packageManifest?: { install?: unknown };
};

function writeRuntimeModule(body: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bulge-registry-contract-"));
  const source = path.join(dir, "index.mjs");
  fs.writeFileSync(source, body, "utf-8");
  return { dir, source };
}

async function importRegistryWith(params: {
  candidates: MockCandidate[];
  manifests: ReadonlyMap<string, { ok: true; manifest: { id: string } }>;
  requestedPluginIds?: string[];
}) {
  vi.resetModules();
  vi.doMock("../../expansion/resources/discovery.js", () => ({
    discoverOpenClawPlugins: () => ({
      candidates: params.candidates,
      diagnostics: [],
    }),
  }));
  vi.doMock("../manifest.js", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../manifest.js")>();
    return {
      ...actual,
      loadPluginManifest: (rootDir: string) =>
        params.manifests.get(rootDir) ?? {
          ok: false,
          error: "missing manifest",
          manifestPath: `${rootDir}/openclaw.plugin.json`,
        },
    };
  });
  vi.doMock("../../infra/openclaw-root.js", () => ({
    resolveOpenClawPackageRootSync: () => null,
  }));
  const { loadBundledRegistrablePlugins } = await import("./bundled-registry-core.js");
  return loadBundledRegistrablePlugins(params.requestedPluginIds ?? ["openai"]);
}

describe("plugin contract registry fail-closed", () => {
  it("fails closed when a required bundled plugin is missing", async () => {
    const runtime = writeRuntimeModule(`export default { id: "openai", register() {} };`);

    await expect(
      importRegistryWith({
        candidates: [
          {
            origin: "bundled",
            rootDir: runtime.dir,
            source: runtime.source,
          },
        ],
        manifests: new Map([[runtime.dir, { ok: true, manifest: { id: "openai" } }]]),
        requestedPluginIds: ["openai", "anthropic"],
      }),
    ).rejects.toThrow(/missing required bundled plugins/i);
  });

  it("fails closed when a bundled plugin runtime id drifts from its manifest id", async () => {
    const runtime = writeRuntimeModule(`export default { id: "wrong-openai", register() {} };`);

    await expect(
      importRegistryWith({
        candidates: [
          {
            origin: "bundled",
            rootDir: runtime.dir,
            source: runtime.source,
          },
        ],
        manifests: new Map([[runtime.dir, { ok: true, manifest: { id: "openai" } }]]),
      }),
    ).rejects.toThrow(/id mismatch: manifest=openai runtime=wrong-openai/i);
  });

  it("fails closed when a bundled plugin module is not registrable", async () => {
    const runtime = writeRuntimeModule(`export default { id: "openai" };`);

    await expect(
      importRegistryWith({
        candidates: [
          {
            origin: "bundled",
            rootDir: runtime.dir,
            source: runtime.source,
          },
        ],
        manifests: new Map([[runtime.dir, { ok: true, manifest: { id: "openai" } }]]),
      }),
    ).rejects.toThrow(/could not load registrable plugin/i);
  });
});
