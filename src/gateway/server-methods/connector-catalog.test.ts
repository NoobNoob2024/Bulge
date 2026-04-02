import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OptionalPackCatalogEntry } from "../../expansion/resources/optional-pack-catalog.js";
const {
  buildConnectorCatalogReport,
  installConnectorCatalogResource,
  writeConfigFile,
  clearPluginDiscoveryCache,
  clearPluginLoaderCache,
  clearPluginManifestRegistryCache,
  loadOptionalPackCatalog,
} = vi.hoisted(() => ({
  buildConnectorCatalogReport: vi.fn(),
  installConnectorCatalogResource: vi.fn(),
  writeConfigFile: vi.fn(async () => {}),
  clearPluginDiscoveryCache: vi.fn(),
  clearPluginLoaderCache: vi.fn(),
  clearPluginManifestRegistryCache: vi.fn(),
  loadOptionalPackCatalog: vi.fn<() => OptionalPackCatalogEntry[]>(() => []),
}));

vi.mock("../../function/resources/connector-catalog.js", () => ({
  buildConnectorCatalogReport,
}));

vi.mock("../../gnu-auto/resources/connector-install.js", () => ({
  installConnectorCatalogResource,
}));

vi.mock("../../expansion/resources/optional-pack-catalog.js", () => ({
  loadOptionalPackCatalog: () => loadOptionalPackCatalog(),
}));

vi.mock("../../config/config.js", async () => {
  const actual = await vi.importActual<typeof import("../../config/config.js")>(
    "../../config/config.js",
  );
  return {
    ...actual,
    writeConfigFile,
  };
});

vi.mock("../../expansion/resources/discovery.js", () => ({
  clearPluginDiscoveryCache: () => clearPluginDiscoveryCache(),
}));

vi.mock("../../gnu-auto/plugins/loader.js", () => ({
  clearPluginLoaderCache: () => clearPluginLoaderCache(),
}));

vi.mock("../../expansion/resources/manifest-registry.js", () => ({
  clearPluginManifestRegistryCache: () => clearPluginManifestRegistryCache(),
}));

import { connectorCatalogHandlers } from "./connector-catalog.js";

beforeEach(() => {
  vi.clearAllMocks();
  loadOptionalPackCatalog.mockReturnValue([]);
});

describe("connector.catalog handler", () => {
  it("separates connector/provider/app/plugin-runtime/skill resources", () => {
    buildConnectorCatalogReport.mockReturnValue({
      sections: [
        { id: "connectors", label: "Connectors", kind: "connector", entries: [] },
        { id: "providers", label: "Providers", kind: "provider", entries: [] },
        { id: "apps", label: "Apps", kind: "app", entries: [] },
        { id: "skills", label: "Skills", kind: "skill", entries: [] },
        { id: "plugin-runtimes", label: "Plugin Runtimes", kind: "plugin-runtime", entries: [] },
      ],
    });

    const respond = vi.fn();
    void connectorCatalogHandlers["connector.catalog"]({
      req: { type: "req", id: "req-1", method: "connector.catalog" },
      params: {},
      respond,
      client: null,
      isWebchatConnect: () => false,
      context: {} as never,
    });

    const payload = respond.mock.calls[0]?.[1];
    expect(payload.sections.map((entry: { kind: string }) => entry.kind)).toEqual([
      "connector",
      "provider",
      "app",
      "skill",
      "plugin-runtime",
    ]);
  });

  it("installs connector optional packs through the canonical gateway method", async () => {
    loadOptionalPackCatalog.mockReturnValue([
      {
        pluginId: "memory-lancedb",
        label: "LanceDB Memory",
        description: "Optional memory runtime",
        ownershipState: "plugin-runtime",
        channels: [],
        providers: [],
        install: {
          npmSpec: "@bulge/memory-lancedb",
          localPath: "extensions/memory-lancedb",
          defaultChoice: "npm",
        },
      } as const,
    ]);
    installConnectorCatalogResource.mockResolvedValue({
      ok: true,
      config: { plugins: {} },
      pluginId: "memory-lancedb",
      mode: "npm",
      message: "Installed LanceDB Memory from npm",
    });

    const respond = vi.fn();
    await connectorCatalogHandlers["connector.install"]({
      req: { type: "req", id: "req-2", method: "connector.install" },
      params: { resourceId: "memory-lancedb" },
      respond,
      client: null,
      isWebchatConnect: () => false,
      context: {} as never,
    });

    expect(installConnectorCatalogResource).toHaveBeenCalled();
    expect(writeConfigFile).toHaveBeenCalled();
    expect(clearPluginDiscoveryCache).toHaveBeenCalled();
    expect(clearPluginLoaderCache).toHaveBeenCalled();
    expect(clearPluginManifestRegistryCache).toHaveBeenCalled();
    expect(respond.mock.calls[0]?.[0]).toBe(true);
    expect(respond.mock.calls[0]?.[1]).toEqual({
      ok: true,
      resourceId: "memory-lancedb",
      runtimeId: "memory-lancedb",
      installMode: "npm",
      message: "Installed LanceDB Memory from npm",
    });
  });
});
