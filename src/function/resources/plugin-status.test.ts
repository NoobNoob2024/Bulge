import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPluginStatusReport } from "./plugin-status.js";

const loadConfigMock = vi.fn();
const loadOpenClawPluginsMock = vi.fn();
const loadPluginManifestRegistryMock = vi.fn();

vi.mock("../../config/config.js", () => ({
  loadConfig: () => loadConfigMock(),
}));

vi.mock("../../gnu-auto/plugins/loader.js", () => ({
  loadOpenClawPlugins: (...args: unknown[]) => loadOpenClawPluginsMock(...args),
}));

vi.mock("../../expansion/resources/manifest-registry.js", () => ({
  loadPluginManifestRegistry: (...args: unknown[]) => loadPluginManifestRegistryMock(...args),
}));

vi.mock("../../agents/agent-scope.js", () => ({
  resolveAgentWorkspaceDir: () => undefined,
  resolveDefaultAgentId: () => "default",
  resolveAgentDir: () => "/tmp/agents/default/agent",
}));

vi.mock("../../agents/workspace.js", () => ({
  DEFAULT_AGENT_WORKSPACE_DIR: "/default-workspace",
  resolveDefaultAgentWorkspaceDir: () => "/default-workspace",
}));

describe("buildPluginStatusReport", () => {
  beforeEach(() => {
    loadConfigMock.mockReset();
    loadOpenClawPluginsMock.mockReset();
    loadPluginManifestRegistryMock.mockReset();
    loadConfigMock.mockReturnValue({});
    loadOpenClawPluginsMock.mockReturnValue({
      plugins: [],
      diagnostics: [],
      channels: [],
      providers: [],
      tools: [],
      hooks: [],
      gatewayHandlers: {},
      cliRegistrars: [],
      services: [],
      commands: [],
    });
    loadPluginManifestRegistryMock.mockReturnValue({
      plugins: [],
      diagnostics: [],
    });
  });

  it("forwards an explicit env to plugin loading", () => {
    const env = { HOME: "/tmp/bulge-home" } as NodeJS.ProcessEnv;

    buildPluginStatusReport({
      config: {},
      workspaceDir: "/workspace",
      env,
    });

    expect(loadOpenClawPluginsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        config: {},
        workspaceDir: "/workspace",
        env,
      }),
    );
  });

  it("attaches separated lifecycle status to discovered plugins", () => {
    loadConfigMock.mockReturnValue({
      auth: {
        profiles: {
          "openai:api": { provider: "openai", mode: "api_key" },
        },
      },
      plugins: {
        installs: {
          openai: {
            source: "npm",
            installKind: "optional-pack",
          },
        },
      },
    });
    loadOpenClawPluginsMock.mockReturnValue({
      plugins: [
        {
          id: "openai",
          name: "openai",
          source: "/tmp/openai",
          origin: "global",
          enabled: true,
          status: "loaded",
          toolNames: [],
          hookNames: [],
          channelIds: [],
          providerIds: ["openai"],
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
        },
      ],
      diagnostics: [],
      channels: [],
      providers: [],
      tools: [],
      hooks: [],
      gatewayHandlers: {},
      cliRegistrars: [],
      services: [],
      commands: [],
    });
    loadPluginManifestRegistryMock.mockReturnValue({
      plugins: [
        {
          id: "openai",
          providers: ["openai"],
          providerAuthChoices: [],
          providerAuthEnvVars: {},
        },
      ],
      diagnostics: [],
    });

    const report = buildPluginStatusReport({
      config: loadConfigMock(),
      workspaceDir: "/workspace",
    });

    expect(report.plugins[0]?.lifecycle).toEqual({
      installState: "installed",
      activationState: "enabled",
      trustState: "untrusted",
      authorizationState: "unauthorized",
      runtimeState: "loaded",
      ownershipState: "provider",
      artifactBoundary: "installed-npm",
      installSource: "npm",
      installKind: "optional-pack",
      optionalPack: true,
    });
  });

  it("marks explicitly trusted installed plugins as trusted", () => {
    loadConfigMock.mockReturnValue({
      plugins: {
        entries: {
          feishu: {
            trusted: true,
          },
        },
        installs: {
          feishu: {
            source: "npm",
            installKind: "optional-pack",
          },
        },
      },
    });
    loadOpenClawPluginsMock.mockReturnValue({
      plugins: [
        {
          id: "feishu",
          name: "feishu",
          source: "/tmp/feishu",
          origin: "global",
          enabled: false,
          status: "disabled",
          toolNames: [],
          hookNames: [],
          channelIds: ["feishu"],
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
        },
      ],
      diagnostics: [],
      channels: [],
      providers: [],
      tools: [],
      hooks: [],
      gatewayHandlers: {},
      cliRegistrars: [],
      services: [],
      commands: [],
    });
    loadPluginManifestRegistryMock.mockReturnValue({
      plugins: [
        {
          id: "feishu",
          providers: [],
          providerAuthChoices: [],
          providerAuthEnvVars: {},
        },
      ],
      diagnostics: [],
    });

    const report = buildPluginStatusReport({
      config: loadConfigMock(),
      workspaceDir: "/workspace",
    });

    expect(report.plugins[0]?.lifecycle.trustState).toBe("trusted");
    expect(report.plugins[0]?.lifecycle.ownershipState).toBe("connector");
    expect(report.plugins[0]?.lifecycle.artifactBoundary).toBe("installed-npm");
  });
});
