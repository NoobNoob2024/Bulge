import type { GatewayBrowserClient } from "../../../../gateway.ts";
import type { AgentsListResult } from "../../../../types.ts";

export type AssistantRosterState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  assistantRosterLoading: boolean;
  assistantRosterError: string | null;
  assistantRoster: AgentsListResult | null;
  assistantSelectedId: string | null;
};

export async function loadAssistantRoster(state: AssistantRosterState) {
  if (!state.client || !state.connected) {
    return;
  }
  if (state.assistantRosterLoading) {
    return;
  }
  state.assistantRosterLoading = true;
  state.assistantRosterError = null;
  try {
    const res = await state.client.request<AgentsListResult>("agents.list", {});
    if (res) {
      state.assistantRoster = res;
      const selected = state.assistantSelectedId;
      const known = res.agents.some((entry) => entry.id === selected);
      if (!selected || !known) {
        state.assistantSelectedId = res.defaultId ?? res.agents[0]?.id ?? null;
      }
    }
  } catch (err) {
    state.assistantRosterError = String(err);
  } finally {
    state.assistantRosterLoading = false;
  }
}
