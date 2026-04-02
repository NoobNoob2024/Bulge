import { normalizeProviderId, normalizeProviderIdForAuth } from "../../../src/agents/provider-id.ts";
import type { ModelCatalogEntry } from "./types.ts";

export type ChatModelOverride =
  | {
      kind: "qualified";
      value: string;
    }
  | {
      kind: "raw";
      value: string;
    };

export function buildQualifiedChatModelValue(model: string, provider?: string | null): string {
  const trimmedModel = model.trim();
  if (!trimmedModel) {
    return "";
  }
  const trimmedProvider = provider?.trim();
  return trimmedProvider ? `${trimmedProvider}/${trimmedModel}` : trimmedModel;
}

export function createChatModelOverride(value: string): ChatModelOverride | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.includes("/")) {
    return { kind: "qualified", value: trimmed };
  }
  return { kind: "raw", value: trimmed };
}

export function normalizeChatModelOverrideValue(
  override: ChatModelOverride | null | undefined,
  catalog: ModelCatalogEntry[],
): string {
  if (!override) {
    return "";
  }
  const trimmed = override?.value.trim();
  if (!trimmed) {
    return "";
  }
  if (override.kind === "qualified") {
    const slash = trimmed.indexOf("/");
    if (slash > 0) {
      const provider = trimmed.slice(0, slash).trim();
      const model = trimmed.slice(slash + 1).trim();
      if (provider && model) {
        const normalizedProvider = normalizeProviderId(provider);
        const normalizedAuthProvider = normalizeProviderIdForAuth(provider);
        let matchedValue = "";
        for (const entry of catalog) {
          if (entry.id.trim().toLowerCase() !== model.toLowerCase()) {
            continue;
          }
          const entryProvider = entry.provider?.trim() ?? "";
          const providerMatches =
            normalizeProviderId(entryProvider) === normalizedProvider ||
            normalizeProviderIdForAuth(entryProvider) === normalizedAuthProvider;
          if (!providerMatches) {
            continue;
          }
          const candidate = buildQualifiedChatModelValue(entry.id, entry.provider);
          if (!matchedValue) {
            matchedValue = candidate;
            continue;
          }
          if (matchedValue.toLowerCase() !== candidate.toLowerCase()) {
            return trimmed;
          }
        }
        if (matchedValue) {
          return matchedValue;
        }
      }
    }
    return trimmed;
  }

  let matchedValue = "";
  for (const entry of catalog) {
    if (entry.id.trim().toLowerCase() !== trimmed.toLowerCase()) {
      continue;
    }
    const candidate = buildQualifiedChatModelValue(entry.id, entry.provider);
    if (!matchedValue) {
      matchedValue = candidate;
      continue;
    }
    if (matchedValue.toLowerCase() !== candidate.toLowerCase()) {
      return trimmed;
    }
  }
  return matchedValue || trimmed;
}

export function resolveServerChatModelValue(
  model?: string | null,
  provider?: string | null,
): string {
  if (typeof model !== "string") {
    return "";
  }
  return buildQualifiedChatModelValue(model, provider);
}

export function formatChatModelDisplay(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }
  const separator = trimmed.indexOf("/");
  if (separator <= 0) {
    return trimmed;
  }
  return `${trimmed.slice(separator + 1)} · ${trimmed.slice(0, separator)}`;
}

export function buildChatModelOption(entry: ModelCatalogEntry): { value: string; label: string } {
  const provider = entry.provider?.trim();
  return {
    value: buildQualifiedChatModelValue(entry.id, provider),
    label: provider ? `${entry.id} · ${provider}` : entry.id,
  };
}
