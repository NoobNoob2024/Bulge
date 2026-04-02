import type { GatewayBrowserClient } from "../../../../gateway.ts";
import type { SessionsListResult } from "../../../../types.ts";

export type ChatSessionRosterState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  chatSessionRosterLoading: boolean;
  chatSessionRoster: SessionsListResult | null;
  chatSessionRosterError: string | null;
};

export async function loadChatSessionRoster(
  state: ChatSessionRosterState,
  overrides?: {
    activeMinutes?: number;
    limit?: number;
    includeGlobal?: boolean;
    includeUnknown?: boolean;
  },
) {
  if (!state.client || !state.connected) {
    return;
  }
  if (state.chatSessionRosterLoading) {
    return;
  }
  state.chatSessionRosterLoading = true;
  state.chatSessionRosterError = null;
  try {
    const includeGlobal = overrides?.includeGlobal ?? true;
    const includeUnknown = overrides?.includeUnknown ?? false;
    const activeMinutes = overrides?.activeMinutes ?? 0;
    const limit = overrides?.limit ?? 0;
    const params: Record<string, unknown> = {
      includeGlobal,
      includeUnknown,
    };
    if (activeMinutes > 0) {
      params.activeMinutes = activeMinutes;
    }
    if (limit > 0) {
      params.limit = limit;
    }
    const res = await state.client.request<SessionsListResult | undefined>("sessions.list", params);
    if (res) {
      state.chatSessionRoster = res;
    }
  } catch (err) {
    state.chatSessionRosterError = String(err);
  } finally {
    state.chatSessionRosterLoading = false;
  }
}

export async function patchChatSessionRosterEntry(
  state: ChatSessionRosterState,
  key: string,
  patch: {
    label?: string | null;
    thinkingLevel?: string | null;
    fastMode?: boolean | null;
    verboseLevel?: string | null;
    reasoningLevel?: string | null;
  },
) {
  if (!state.client || !state.connected) {
    return;
  }
  const params: Record<string, unknown> = { key };
  if ("label" in patch) {
    params.label = patch.label;
  }
  if ("thinkingLevel" in patch) {
    params.thinkingLevel = patch.thinkingLevel;
  }
  if ("fastMode" in patch) {
    params.fastMode = patch.fastMode;
  }
  if ("verboseLevel" in patch) {
    params.verboseLevel = patch.verboseLevel;
  }
  if ("reasoningLevel" in patch) {
    params.reasoningLevel = patch.reasoningLevel;
  }
  try {
    await state.client.request("sessions.patch", params);
    await loadChatSessionRoster(state);
  } catch (err) {
    state.chatSessionRosterError = String(err);
  }
}

export async function deleteChatSessionRosterEntry(
  state: ChatSessionRosterState,
  key: string,
): Promise<boolean> {
  if (!state.client || !state.connected) {
    return false;
  }
  if (state.chatSessionRosterLoading) {
    return false;
  }
  const confirmed = window.confirm(
    `Delete session "${key}"?\n\nDeletes the session entry and archives its transcript.`,
  );
  if (!confirmed) {
    return false;
  }
  state.chatSessionRosterLoading = true;
  state.chatSessionRosterError = null;
  try {
    await state.client.request("sessions.delete", { key, deleteTranscript: true });
    return true;
  } catch (err) {
    state.chatSessionRosterError = String(err);
    return false;
  } finally {
    state.chatSessionRosterLoading = false;
  }
}

export async function deleteChatSessionRosterEntryAndRefresh(
  state: ChatSessionRosterState,
  key: string,
): Promise<boolean> {
  const deleted = await deleteChatSessionRosterEntry(state, key);
  if (!deleted) {
    return false;
  }
  await loadChatSessionRoster(state);
  return true;
}
