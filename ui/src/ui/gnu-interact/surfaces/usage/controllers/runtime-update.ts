import type { GatewayBrowserClient } from "../../../../gateway.ts";

export type RuntimeUpdateState = {
  client: GatewayBrowserClient | null;
  connected: boolean;
  updateRunning: boolean;
  sessionKey: string;
  lastError: string | null;
};

export async function runRuntimeUpdate(state: RuntimeUpdateState) {
  if (!state.client || !state.connected) {
    return;
  }
  state.updateRunning = true;
  state.lastError = null;
  try {
    const res = await state.client.request<{
      ok?: boolean;
      result?: { status?: string; reason?: string };
    }>("update.run", {
      sessionKey: state.sessionKey,
    });
    if (res && res.ok === false) {
      const status = res.result?.status ?? "error";
      const reason = res.result?.reason ?? "Update failed.";
      state.lastError = `Update ${status}: ${reason}`;
    }
  } catch (err) {
    state.lastError = String(err);
  } finally {
    state.updateRunning = false;
  }
}
