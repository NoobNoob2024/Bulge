/* @vitest-environment jsdom */

import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUsageHub } from "../gnu-interact/surfaces/usage/usage-hub.ts";
import { renderConnectorSurface } from "../gnu-interact/surfaces/connector/connector-surface.ts";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("workspace hubs", () => {
  it("renders usage as a single work surface without legacy top-signals chrome", () => {
    const container = document.createElement("div");
    render(
      renderUsageHub({
        state: {
          connected: true,
          usageProviderAuthEntries: [],
          usageKeyDraftProvider: "openai",
          usageKeyDraftValue: "",
          usageProviderAuthSaving: false,
          usageProviderAuthLoading: false,
          usageProviderAuthError: null,
          usageResult: null,
          usageCostSummary: null,
          usageStatusSummary: {
            updatedAt: Date.now(),
            providers: [
              {
                provider: "anthropic",
                displayName: "Claude",
                windows: [{ label: "5h", usedPercent: 42 }],
              },
            ],
          },
          usageError: null,
          usageLoading: false,
          chatModelCatalog: [],
        } as never,
        debouncedLoadUsage: () => undefined,
        onSaveProviderKey: () => undefined,
        onReloadKeys: () => undefined,
      }),
      container,
    );

    expect(container.textContent).toContain("Auth profiles");
    expect(container.textContent).toContain("Available models");
    expect(container.textContent).toContain("Gateway link");
    expect(container.textContent).toContain("Add provider key");
    expect(container.textContent).toContain("Provider API usage");
    expect(container.textContent).toContain("Claude");
    expect(container.textContent).not.toContain("Top signals");
    expect(container.textContent).not.toContain("Top agents");
  });

  it("shows a closed-out add-key message when all direct-key providers are already configured", () => {
    const container = document.createElement("div");
    render(
      renderUsageHub({
        state: {
          connected: true,
          usageProviderAuthEntries: [
            { provider: "openai", profileId: "openai:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "anthropic", profileId: "anthropic:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "openrouter", profileId: "openrouter:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "xai", profileId: "xai:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "groq", profileId: "groq:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "deepseek", profileId: "deepseek:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "mistral", profileId: "mistral:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "moonshot", profileId: "moonshot:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "kimi", profileId: "kimi:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "azure", profileId: "azure:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "ollama", profileId: "ollama:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "vercel-gateway", profileId: "vercel-gateway:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "together", profileId: "together:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "fireworks", profileId: "fireworks:control-ui", type: "api_key", hasCredential: true, email: null },
            { provider: "google", profileId: "google:control-ui", type: "api_key", hasCredential: true, email: null },
          ],
          usageKeyDraftProvider: "openai",
          usageKeyDraftValue: "",
          usageProviderAuthSaving: false,
          usageProviderAuthLoading: false,
          usageProviderAuthError: null,
          usageResult: null,
          usageCostSummary: null,
          usageStatusSummary: null,
          usageError: null,
          usageLoading: false,
          chatModelCatalog: [],
        } as never,
        debouncedLoadUsage: () => undefined,
        onSaveProviderKey: () => undefined,
        onReloadKeys: () => undefined,
      }),
      container,
    );

    expect(container.textContent).toContain("All known direct-key providers are already configured here.");
  });

  it("sends manual sign-in commands to the sidebar instead of window.prompt", async () => {
    const container = document.createElement("div");
    const promptSpy = vi.spyOn(window, "prompt").mockImplementation(() => null);
    const clipboardWriteText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      value: { writeText: clipboardWriteText },
    });
    const handleOpenSidebar = vi.fn();
    render(
      renderConnectorSurface({
        connected: true,
        skillsLoading: false,
        skillsReport: null,
        skillsError: null,
        skillsFilter: "",
        skillEdits: {},
        skillMessages: {},
        skillsBusyKey: null,
        connectorCatalogLoading: false,
        connectorCatalogError: null,
        connectorCatalogResult: {
          sections: [
            {
              kind: "connector",
              label: "Connectors",
              entries: [
                {
                  id: "telegram",
                  label: "Telegram",
                  description: "Telegram connector",
                  channels: ["telegram"],
                  installOptions: [],
                  pluginLifecycle: {
                    ownershipState: "installed",
                    installState: "installed",
                    activationState: "active",
                    trustState: "trusted",
                    authorizationState: "authorized",
                    runtimeState: "ready",
                    artifactBoundary: "optional-pack",
                  },
                },
              ],
            },
          ],
        },
        connectorResourceBusyKey: null,
        connectorResourceMessages: {},
        assistantSelectedId: null,
        assistantRoster: null,
        handleOpenSidebar,
        sidebarError: null,
      } as never),
      container,
    );

    container.querySelector<HTMLButtonElement>("button")?.click();
    const buttons = Array.from(container.querySelectorAll("button"));
    const signInButton = buttons.find((button) => button.textContent?.includes("Show sign-in steps"));
    signInButton?.click();
    await Promise.resolve();

    expect(promptSpy).not.toHaveBeenCalled();
    expect(handleOpenSidebar).toHaveBeenCalledWith(expect.stringContaining("bulge channels login --channel telegram"));
    expect(clipboardWriteText).toHaveBeenCalledWith("bulge channels login --channel telegram");
  });
});
