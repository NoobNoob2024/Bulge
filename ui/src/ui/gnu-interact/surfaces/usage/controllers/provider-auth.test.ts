import { describe, expect, it, vi } from "vitest";
import {
  loadUsageProviderAuth,
  saveUsageProviderAuthKey,
  type UsageProviderAuthState,
} from "./provider-auth.ts";

function createState(): UsageProviderAuthState {
  return {
    client: null,
    connected: false,
    chatModelsLoading: false,
    chatModelCatalog: [],
    usageProviderAuthLoading: false,
    usageProviderAuthSaving: false,
    usageProviderAuthEntries: [],
    usageProviderAuthError: null,
  };
}

describe("usage provider auth controller", () => {
  it("reloads the chat model catalog after loading auth entries", async () => {
    const request = vi.fn().mockImplementation(async (method: string) => {
      if (method === "usage.providerAuth.list") {
        return {
          entries: [{ provider: "google", profileId: "google:control-ui", type: "api_key" }],
        };
      }
      if (method === "models.list") {
        return {
          models: [
            {
              id: "gemini-3.1-flash-preview",
              name: "gemini-3.1-flash-preview",
              provider: "google-gemini-cli",
              available: true,
            },
          ],
        };
      }
      throw new Error(`unexpected request ${method}`);
    });
    const state = createState();
    state.connected = true;
    state.client = { request } as unknown as UsageProviderAuthState["client"];

    await loadUsageProviderAuth(state);

    expect(request.mock.calls.map((call) => call[0])).toEqual([
      "usage.providerAuth.list",
      "models.list",
    ]);
    expect(request).toHaveBeenNthCalledWith(2, "models.list", { scope: "control-ui" });
    expect(state.chatModelCatalog).toEqual([
      {
        id: "gemini-3.1-flash-preview",
        name: "gemini-3.1-flash-preview",
        provider: "google-gemini-cli",
        available: true,
      },
    ]);
  });

  it("reloads the chat model catalog after saving a provider key", async () => {
    const request = vi.fn().mockImplementation(async (method: string) => {
      if (method === "usage.providerAuth.upsertApiKey") {
        return {
          entries: [{ provider: "openai", profileId: "openai:control-ui", type: "api_key" }],
        };
      }
      if (method === "models.list") {
        return {
          models: [{ id: "gpt-5", name: "GPT-5", provider: "openai", available: true }],
        };
      }
      throw new Error(`unexpected request ${method}`);
    });
    const state = createState();
    state.connected = true;
    state.client = { request } as unknown as UsageProviderAuthState["client"];

    await saveUsageProviderAuthKey(state, "openai", "sk-test");

    expect(request.mock.calls.map((call) => call[0])).toEqual([
      "usage.providerAuth.upsertApiKey",
      "models.list",
    ]);
    expect(request).toHaveBeenNthCalledWith(2, "models.list", { scope: "control-ui" });
    expect(state.chatModelCatalog).toEqual([
      { id: "gpt-5", name: "GPT-5", provider: "openai", available: true },
    ]);
  });
});
