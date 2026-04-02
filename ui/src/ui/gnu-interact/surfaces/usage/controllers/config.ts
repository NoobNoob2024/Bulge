import type { GatewayBrowserClient } from "../../../../gateway.ts";
import type { ConfigSnapshot } from "../../../../types.ts";
import {
  cloneConfigObject,
  setPathValue,
} from "./config/form-utils.ts";

export type UsageConfigState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  configLoading: boolean;
  configSaving: boolean;
  configSnapshot: ConfigSnapshot | null;
  configForm: Record<string, unknown> | null;
  configFormOriginal: Record<string, unknown> | null;
  configFormDirty: boolean;
  lastError: string | null;
};

const DEFAULT_PROVIDER_KEYS = [
  "openai",
  "anthropic",
  "openrouter",
  "xai",
  "groq",
  "deepseek",
  "mistral",
  "moonshot",
  "kimi",
  "azure",
  "ollama",
  "vercel-gateway",
  "together",
  "fireworks",
] as const;

function getPathValue(
  source: Record<string, unknown> | null | undefined,
  path: Array<string | number>,
): string {
  let current: unknown = source ?? null;
  for (const segment of path) {
    if (current == null || typeof current !== "object") {
      return "";
    }
    current = (current as Record<string, unknown>)[String(segment)];
  }
  return typeof current === "string" ? current : "";
}

function listProviderKeys(
  source: Record<string, unknown> | null | undefined,
  fallback?: Record<string, unknown> | null  ,
): string[] {
  const fromSource =
    ((source?.models as Record<string, unknown> | undefined)?.providers as
      | Record<string, unknown>
      | undefined) ?? {};
  const fromFallback =
    ((fallback?.models as Record<string, unknown> | undefined)?.providers as
      | Record<string, unknown>
      | undefined) ?? {};
  return Array.from(
    new Set([...DEFAULT_PROVIDER_KEYS, ...Object.keys(fromSource), ...Object.keys(fromFallback)]),
  ).filter(Boolean);
}

function buildUsageConfigPatch(state: UsageConfigState): Record<string, unknown> {
  const original =
    state.configFormOriginal ??
    (state.configSnapshot?.config as Record<string, unknown> | null) ??
    {};
  const current =
    state.configForm ?? (state.configSnapshot?.config as Record<string, unknown> | null) ?? {};
  const providerKeys = listProviderKeys(current, original);
  const providersPatch: Record<string, unknown> = {};

  for (const provider of providerKeys) {
    const path = ["models", "providers", provider, "apiKey"] as const;
    const before = getPathValue(original, [...path]).trim();
    const after = getPathValue(current, [...path]).trim();
    if (before === after) {
      continue;
    }
    providersPatch[provider] = { apiKey: after || null };
  }

  if (Object.keys(providersPatch).length === 0) {
    return {};
  }

  return {
    models: {
      providers: providersPatch,
    },
  };
}

export async function loadUsageConfig(state: UsageConfigState) {
  if (!state.client || !state.connected) {
    return;
  }
  state.configLoading = true;
  state.lastError = null;
  try {
    const res = await state.client.request<ConfigSnapshot>("config.get", {});
    applyUsageConfigSnapshot(state, res);
  } catch (err) {
    state.lastError = String(err);
  } finally {
    state.configLoading = false;
  }
}

export function applyUsageConfigSnapshot(state: UsageConfigState, snapshot: ConfigSnapshot) {
  state.configSnapshot = snapshot;
  if (!state.configFormDirty) {
    state.configForm = cloneConfigObject(snapshot.config ?? {});
    state.configFormOriginal = cloneConfigObject(snapshot.config ?? {});
  }
}
export async function saveUsageConfig(state: UsageConfigState) {
  if (!state.client || !state.connected) {
    return;
  }
  state.configSaving = true;
  state.lastError = null;
  try {
    const baseHash = state.configSnapshot?.hash;
    if (!baseHash) {
      state.lastError = "Config hash missing; reload and retry.";
      return;
    }
    const patch = buildUsageConfigPatch(state);
    if (Object.keys(patch).length === 0) {
      state.configFormDirty = false;
      return;
    }
    await state.client.request("config.patch", {
      raw: JSON.stringify(patch, null, 2),
      baseHash,
    });
    state.configFormDirty = false;
    await loadUsageConfig(state);
  } catch (err) {
    state.lastError = String(err);
  } finally {
    state.configSaving = false;
  }
}

export function updateUsageConfigFormValue(
  state: UsageConfigState,
  path: Array<string | number>,
  value: unknown,
) {
  const base = cloneConfigObject(state.configForm ?? state.configSnapshot?.config ?? {});
  setPathValue(base, path, value);
  state.configForm = base;
  state.configFormDirty = true;
}

export function removeUsageConfigFormValue(state: UsageConfigState, path: Array<string | number>) {
  updateUsageConfigFormValue(state, path, null);
}
