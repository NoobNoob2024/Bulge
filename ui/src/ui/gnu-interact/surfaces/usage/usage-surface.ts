import type { AppViewState } from "../../shell/app-view-state.ts";
import { loadUsageProviderAuth, saveUsageProviderAuthKey } from "./controllers/provider-auth.ts";
import type { UsageState } from "./controllers/usage.ts";
import { renderUsageHub } from "./usage-hub.ts";

export function renderUsageSurface(
  state: AppViewState,
  debouncedLoadUsage: (state: UsageState) => void,
) {
  return renderUsageHub({
    state,
    debouncedLoadUsage,
    onSaveProviderKey: (provider, value) => saveUsageProviderAuthKey(state, provider, value),
    onReloadKeys: () => loadUsageProviderAuth(state),
  });
}
