import { describe, expect, it, vi } from "vitest";
import {
  applyUsageConfigSnapshot,
  loadUsageConfig,
  saveUsageConfig,
  updateUsageConfigFormValue,
  type UsageConfigState,
} from "../gnu-interact/surfaces/usage/controllers/config.ts";

function createState(): UsageConfigState {
  return {
    client: null,
    connected: false,
    configForm: null,
    configFormDirty: false,
    configFormOriginal: null,
    configLoading: false,
    configSaving: false,
    configSnapshot: null,
    lastError: null,
  };
}

describe("loadUsageConfig", () => {
  it("loads config snapshot and seeds editable form", async () => {
    const request = vi.fn().mockResolvedValue({
      hash: "hash-1",
      config: { models: { providers: { openai: { apiKey: "sk-test" } } } },
      valid: true,
      issues: [],
      raw: "{}",
    });
    const state = createState();
    state.connected = true;
    state.client = { request } as unknown as UsageConfigState["client"];

    await loadUsageConfig(state);

    expect(request).toHaveBeenCalledWith("config.get", {});
    expect(state.configSnapshot?.hash).toBe("hash-1");
    expect(state.configForm).toEqual({
      models: { providers: { openai: { apiKey: "sk-test" } } },
    });
    expect(state.configFormOriginal).toEqual({
      models: { providers: { openai: { apiKey: "sk-test" } } },
    });
  });
});

describe("applyUsageConfigSnapshot", () => {
  it("preserves pending edits when the form is dirty", () => {
    const state = createState();
    state.configFormDirty = true;
    state.configForm = { models: { providers: { openai: { apiKey: "local-edit" } } } };
    state.configFormOriginal = { original: true };

    applyUsageConfigSnapshot(state, {
      config: { models: { providers: { openai: { apiKey: "server-value" } } } },
      valid: true,
      issues: [],
      raw: "{}",
    });

    expect(state.configForm).toEqual({
      models: { providers: { openai: { apiKey: "local-edit" } } },
    });
    expect(state.configFormOriginal).toEqual({ original: true });
  });
});

describe("updateUsageConfigFormValue", () => {
  it("seeds from snapshot and marks the form dirty", () => {
    const state = createState();
    state.configSnapshot = {
      config: { models: { providers: { openai: { apiKey: "sk-old" } } } },
      valid: true,
      issues: [],
      raw: "{}",
    };

    updateUsageConfigFormValue(state, ["models", "providers", "anthropic", "apiKey"], "ak-new");

    expect(state.configFormDirty).toBe(true);
    expect(state.configForm).toEqual({
      models: {
        providers: {
          openai: { apiKey: "sk-old" },
          anthropic: { apiKey: "ak-new" },
        },
      },
    });
  });
});

describe("saveUsageConfig", () => {
  it("writes config.patch with only edited provider key fields", async () => {
    const request = vi.fn().mockImplementation(async (method: string) => {
      if (method === "config.get") {
        return {
          hash: "hash-2",
          config: {
            models: {
              providers: {
                openai: { apiKey: "sk-saved" },
                google: {
                  apiKey: "g-saved",
                  baseUrl: "https://example.invalid",
                  models: [{ id: "gemini-1.5-pro" }],
                },
              },
            },
          },
          valid: true,
          issues: [],
          raw: "{}",
        };
      }
      return {};
    });
    const state = createState();
    state.connected = true;
    state.client = { request } as unknown as UsageConfigState["client"];
    state.configSnapshot = {
      hash: "hash-1",
      config: {
        models: {
          providers: {
            openai: { apiKey: "sk-old" },
            google: {
              apiKey: "g-old",
              baseUrl: "https://example.invalid",
              models: [{ id: "gemini-1.5-pro" }],
            },
          },
        },
      },
      valid: true,
      issues: [],
      raw: "{}",
    };
    state.configFormOriginal = cloneStructured(state.configSnapshot.config ?? {});
    state.configForm = {
      models: {
        providers: {
          openai: { apiKey: "sk-new" },
          google: {
            apiKey: "g-new",
            baseUrl: "https://example.invalid",
            models: [{ id: "gemini-1.5-pro" }],
          },
        },
      },
    };
    state.configFormDirty = true;

    await saveUsageConfig(state);

    expect(request.mock.calls[0]?.[0]).toBe("config.patch");
    expect(request.mock.calls[0]?.[1]).toEqual({
      raw: JSON.stringify(
        {
          models: {
            providers: {
              openai: { apiKey: "sk-new" },
              google: { apiKey: "g-new" },
            },
          },
        },
        null,
        2,
      ),
      baseHash: "hash-1",
    });
    expect(state.configFormDirty).toBe(false);
    expect(state.configSnapshot?.hash).toBe("hash-2");
  });
});

function cloneStructured<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
