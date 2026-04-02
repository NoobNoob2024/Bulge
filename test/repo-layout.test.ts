import { describe, expect, it } from "vitest";
import {
  buildOpenClawLayoutManifest,
  resolveOpenClawRepoLayout,
} from "../scripts/lib/repo-layout.mjs";
import { collectBuildLayoutManifestErrors } from "../scripts/release-check.ts";

describe("bulge repo layout", () => {
  it("resolves canonical source/build/runtime roots from a repo root", () => {
    const layout = resolveOpenClawRepoLayout({ repoRoot: "/tmp/bulge" });
    expect(layout.extensionsRoot).toBe("/tmp/bulge/extensions");
    expect(layout.appsRoot).toBe("/tmp/bulge/apps");
    expect(layout.distExtensionsRoot).toBe("/tmp/bulge/dist/extensions");
    expect(layout.runtimeExtensionsRoot).toBe("/tmp/bulge/dist-runtime/extensions");
    expect(layout.buildLayoutPath).toBe("/tmp/bulge/dist/build-layout.json");
  });

  it("keeps build-layout manifest aligned with canonical directory semantics", () => {
    const manifest = buildOpenClawLayoutManifest({});
    expect(collectBuildLayoutManifestErrors(manifest)).toEqual([]);
  });

  it("flags build-layout drift when bundled/runtime roots are rewritten", () => {
    const manifest = buildOpenClawLayoutManifest({});
    const drifted = {
      ...manifest,
      build: {
        ...manifest.build,
        bundledExtensionsRoot: "dist/plugins",
      },
      runtime: {
        ...manifest.runtime,
        runtimeExtensionsRoot: "runtime/extensions",
      },
    };
    expect(collectBuildLayoutManifestErrors(drifted)).toEqual([
      "build-layout manifest drift at build.bundledExtensionsRoot",
      "build-layout manifest drift at runtime.runtimeExtensionsRoot",
    ]);
  });
});
