import type { GatewayBrowserClient } from "../../../../gateway.ts";
import { loadModels } from "../../chat/controllers/models.ts";

export type UsageProviderAuthEntry = {
  provider: string;
  profileId: string;
  type: "api_key" | "oauth" | "token";
  hasCredential: boolean;
  email: string | null;
};

export type UsageProviderAuthState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  chatModelsLoading: boolean;
  chatModelCatalog: Array<{
    id: string;
    name: string;
    provider: string;
    available?: boolean;
  }>;
  usageProviderAuthLoading: boolean;
  usageProviderAuthSaving: boolean;
  usageProviderAuthEntries: UsageProviderAuthEntry[];
  usageProviderAuthError: string | null;
};

function toErrorMessage(err: unknown): string {
  if (typeof err === "string") {
    return err;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return "request failed";
}

async function refreshChatModelCatalog(state: UsageProviderAuthState) {
  if (!state.client || !state.connected) {
    state.chatModelCatalog = [];
    state.chatModelsLoading = false;
    return;
  }
  state.chatModelsLoading = true;
  try {
    state.chatModelCatalog = await loadModels(state.client);
  } finally {
    state.chatModelsLoading = false;
  }
}

export async function loadUsageProviderAuth(state: UsageProviderAuthState) {
  if (!state.client || !state.connected || state.usageProviderAuthLoading) {
    return;
  }
  state.usageProviderAuthLoading = true;
  state.usageProviderAuthError = null;
  try {
    const res = await state.client.request<{ entries?: UsageProviderAuthEntry[] }>(
      "usage.providerAuth.list",
      {},
    );
    state.usageProviderAuthEntries = Array.isArray(res?.entries) ? res.entries : [];
    await refreshChatModelCatalog(state);
  } catch (err) {
    state.usageProviderAuthError = toErrorMessage(err);
  } finally {
    state.usageProviderAuthLoading = false;
  }
}

export async function saveUsageProviderAuthKey(
  state: UsageProviderAuthState,
  provider: string,
  key: string,
) {
  if (!state.client || !state.connected || state.usageProviderAuthSaving) {
    return;
  }
  const trimmedProvider = provider.trim();
  const trimmedKey = key.trim();
  if (!trimmedProvider || !trimmedKey) {
    return;
  }
  state.usageProviderAuthSaving = true;
  state.usageProviderAuthError = null;
  try {
    const res = await state.client.request<{ entries?: UsageProviderAuthEntry[] }>(
      "usage.providerAuth.upsertApiKey",
      {
        provider: trimmedProvider,
        key: trimmedKey,
      },
    );
    state.usageProviderAuthEntries = Array.isArray(res?.entries) ? res.entries : [];
    await refreshChatModelCatalog(state);
  } catch (err) {
    state.usageProviderAuthError = toErrorMessage(err);
  } finally {
    state.usageProviderAuthSaving = false;
  }
}
