import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OptionalPackCatalogEntry } from "../../expansion/resources/optional-pack-catalog.js";
import type { PluginStatusReport } from "./plugin-status.js";

const {
  buildPluginStatusReport,
  buildWorkspaceSkillStatus,
  getRemoteSkillEligibility,
  loadOptionalPackCatalog,
} = vi.hoisted(() => ({
  buildPluginStatusReport: vi.fn(),
  buildWorkspaceSkillStatus: vi.fn(),
  getRemoteSkillEligibility: vi.fn(() => true),
  loadOptionalPackCatalog: vi.fn<() => OptionalPackCatalogEntry[]>(() => []),
}));

vi.mock("./plugin-status.js", () => ({
  buildPluginStatusReport,
}));

vi.mock("../../agents/skills-status.js", () => ({
  buildWorkspaceSkillStatus,
}));

vi.mock("../../infra/skills-remote.js", () => ({
  getRemoteSkillEligibility: () => getRemoteSkillEligibility(),
}));

vi.mock("../../expansion/resources/optional-pack-catalog.js", () => ({
  loadOptionalPackCatalog: () => loadOptionalPackCatalog(),
}));

import { buildConnectorCatalogReport } from "./connector-catalog.js";

function makePluginRecord(overrides: Record<string, unknown>) {
  return {
    id: "plugin",
    name: "Plugin",
    source: "/tmp/plugin.js",
    origin: "bundled" as const,
    enabled: true,
    status: "loaded" as const,
    toolNames: [],
    hookNames: [],
    channelIds: [],
    providerIds: [],
    speechProviderIds: [],
    mediaUnderstandingProviderIds: [],
    webSearchProviderIds: [],
    gatewayMethods: [],
    cliCommands: [],
    services: [],
    commands: [],
    httpRoutes: 0,
    hookCount: 0,
    configSchema: false,
    lifecycle: {
      installState: "installed" as const,
      activationState: "enabled" as const,
      trustState: "trusted" as const,
      authorizationState: "not-applicable" as const,
      runtimeState: "loaded" as const,
      ownershipState: "plugin-runtime" as const,
      artifactBoundary: "bundled-core" as const,
      installSource: "bundled" as const,
      installKind: "bundled" as const,
      optionalPack: false as const,
    },
    ...overrides,
  };
}

describe("buildConnectorCatalogReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadOptionalPackCatalog.mockReturnValue([]);
  });

  it("builds canonical connector/provider/app/skill/plugin-runtime sections from domain reports", () => {
    buildPluginStatusReport.mockReturnValue({
      plugins: [
        makePluginRecord({
          id: "telegram",
          name: "Telegram",
          description: "Connector",
          channelIds: ["telegram"],
        }),
        makePluginRecord({
          id: "openai-provider",
          name: "OpenAI Provider",
          description: "Provider",
          providerIds: ["openai"],
        }),
        makePluginRecord({
          id: "calendar-app",
          name: "Calendar",
          description: "App",
          toolNames: ["calendar.list"],
        }),
        makePluginRecord({
          id: "raw-runtime",
          name: "Raw Runtime",
          description: "Runtime",
        }),
      ],
    } satisfies Partial<PluginStatusReport>);
    buildWorkspaceSkillStatus.mockReturnValue({
      skills: [
        {
          skillKey: "deploy",
          name: "Deploy",
          description: "Deploy skill",
          bundled: false,
          eligible: true,
          disabled: false,
          blockedByAllowlist: false,
          install: [{ id: "uv", kind: "uv", label: "uv", bins: [] }],
        },
      ],
    });

    const report = buildConnectorCatalogReport({
      cfg: {} as never,
      workspaceDir: "/tmp/ws",
    });

    expect(report.sections.map((entry) => entry.kind)).toEqual([
      "connector",
      "provider",
      "app",
      "skill",
      "plugin-runtime",
    ]);
    expect(buildPluginStatusReport).toHaveBeenCalledWith({
      config: {} as never,
      workspaceDir: "/tmp/ws",
    });
    expect(buildWorkspaceSkillStatus).toHaveBeenCalledWith("/tmp/ws", {
      config: {} as never,
      eligibility: { remote: true },
    });
  });

  it("surfaces installable optional packs even when they are not installed", () => {
    buildPluginStatusReport.mockReturnValue({ plugins: [] } satisfies Partial<PluginStatusReport>);
    buildWorkspaceSkillStatus.mockReturnValue({ skills: [] });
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

    const report = buildConnectorCatalogReport({
      cfg: {} as never,
      workspaceDir: "/tmp/ws",
    });

    const runtimeSection = report.sections.find((section) => section.kind === "plugin-runtime");
    expect(runtimeSection?.entries).toEqual([
      expect.objectContaining({
        id: "memory-lancedb",
        resourceId: "memory-lancedb",
        runtimeId: "memory-lancedb",
        installOptions: ["npm", "local"],
      }),
    ]);
  });
});
