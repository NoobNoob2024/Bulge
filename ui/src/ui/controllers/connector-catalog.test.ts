import { describe, expect, it } from "vitest";
import { createConnectorCatalogTestState } from "../test-helpers/controller-state.ts";
import { installConnectorResource, loadConnectorResourceCatalog } from "../gnu-interact/surfaces/connector/controllers/connector-catalog.ts";

describe("loadConnectorResourceCatalog", () => {
  it("loads connector catalog and stores result", async () => {
    const { state, request } = createConnectorCatalogTestState();
    const payload = {
      agentId: "main",
      sections: [{ id: "apps", label: "Apps", kind: "app", entries: [] }],
    };
    request.mockResolvedValue(payload);

    await loadConnectorResourceCatalog(state, "main");

    expect(request).toHaveBeenCalledWith("connector.catalog", { agentId: "main" });
    expect(state.connectorCatalogResult).toEqual(payload);
    expect(state.connectorCatalogError).toBeNull();
    expect(state.connectorCatalogLoading).toBe(false);
  });

  it("captures request errors for connector fallback UI handling", async () => {
    const { state, request } = createConnectorCatalogTestState();
    request.mockRejectedValue(new Error("catalog unavailable"));

    await loadConnectorResourceCatalog(state, "main");

    expect(state.connectorCatalogResult).toBeNull();
    expect(state.connectorCatalogError).toContain("catalog unavailable");
    expect(state.connectorCatalogLoading).toBe(false);
  });

  it("keeps connector catalog focused on connector-specific sections", async () => {
    const { state, request } = createConnectorCatalogTestState();
    request.mockResolvedValue({
      sections: [
        { id: "connectors", label: "Connectors", kind: "connector", entries: [] },
        { id: "skills", label: "Skills", kind: "skill", entries: [] },
      ],
    });

    await loadConnectorResourceCatalog(state, "main");

    expect(state.connectorCatalogResult?.sections.map((section) => section.kind)).toEqual([
      "connector",
      "skill",
    ]);
  });

  it("drops stale connector catalog responses when the selected assistant changes mid-flight", async () => {
    let resolveRequest!: (payload: unknown) => void;
    const { state, request } = createConnectorCatalogTestState();
    request.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const pending = loadConnectorResourceCatalog(state, "main");
    state.assistantSelectedId = "other";
    resolveRequest({
      sections: [{ id: "apps", label: "Apps", kind: "app", entries: [] }],
    });
    await pending;

    expect(state.connectorCatalogResult).toBeNull();
    expect(state.connectorCatalogError).toBeNull();
    expect(state.connectorCatalogLoading).toBe(false);
    expect(state.connectorCatalogLoadingAgentId).toBeNull();
  });

  it("installs connector resources through connector.install and stores success messages", async () => {
    const { state, request } = createConnectorCatalogTestState();
    request
      .mockResolvedValueOnce({ message: "Installed from npm" })
      .mockResolvedValueOnce({
        agentId: "main",
        sections: [{ id: "plugin-runtimes", label: "Plugin Runtimes", kind: "plugin-runtime", entries: [] }],
      });

    await installConnectorResource(state, "main", "memory-lancedb");

    expect(request).toHaveBeenNthCalledWith(1, "connector.install", {
      agentId: "main",
      resourceId: "memory-lancedb",
      installMode: undefined,
    });
    expect(request).toHaveBeenNthCalledWith(2, "connector.catalog", { agentId: "main" });
    expect(state.connectorResourceMessages["memory-lancedb"]).toEqual({
      kind: "success",
      message: "Installed from npm",
    });
    expect(state.connectorResourceBusyKey).toBeNull();
  });
});
