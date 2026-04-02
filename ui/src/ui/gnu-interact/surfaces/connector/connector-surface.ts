import type { AppViewState } from "../../shell/app-view-state.ts";
import { loadAssistantRoster } from "./controllers/assistant-roster.ts";
import {
  installConnectorResource,
  loadConnectorResourceCatalog,
} from "./controllers/connector-catalog.ts";
import {
  installConnectorSkill,
  loadConnectorSkills,
  saveConnectorSkillApiKey,
  updateConnectorSkillDraft,
  updateConnectorSkillEnabled,
} from "./controllers/skills.ts";
import { renderConnectorHub } from "./connector-hub.ts";

export function renderConnectorSurface(state: AppViewState) {
  const showManualLogin = (channels: string[]) => {
    const loginCommands = channels.map((channel) => `bulge channels login --channel ${channel}`);
    const payload = [
      "## Manual sign-in",
      "",
      "Finish attachment from the terminal after installing the connector pack.",
      "",
      "```bash",
      ...loginCommands,
      "```",
    ].join("\n");
    void navigator.clipboard?.writeText(loginCommands.join("\n")).catch(() => {
      state.sidebarError = "Clipboard copy failed. The sign-in commands are still shown in the sidebar.";
    });
    state.handleOpenSidebar(payload);
  };
  return renderConnectorHub({
    connected: state.connected,
    skillsLoading: state.skillsLoading,
    skillsReport: state.skillsReport,
    skillsError: state.skillsError,
    skillsFilter: state.skillsFilter,
    skillEdits: state.skillEdits,
    skillMessages: state.skillMessages,
    skillsBusyKey: state.skillsBusyKey,
    connectorCatalogLoading: state.connectorCatalogLoading,
    connectorCatalogError: state.connectorCatalogError,
    connectorCatalogResult: state.connectorCatalogResult,
    connectorResourceBusyKey: state.connectorResourceBusyKey,
    connectorResourceMessages: state.connectorResourceMessages,
    onRefreshSkills: () => loadConnectorSkills(state, { clearMessages: true }),
    onSkillFilterChange: (next) => (state.skillsFilter = next),
    onToggleSkill: (key, enabled) => updateConnectorSkillEnabled(state, key, enabled),
    onEditSkillKey: (key, value) => updateConnectorSkillDraft(state, key, value),
    onSaveSkillKey: (key) => saveConnectorSkillApiKey(state, key),
    onInstallSkill: (skillKey, name, installId) =>
      installConnectorSkill(state, skillKey, name, installId),
    onRefreshConnectorCatalog: () => {
      const agentId =
        state.assistantSelectedId ??
        state.assistantRoster?.defaultId ??
        state.assistantRoster?.agents?.[0]?.id;
      if (agentId) {
        return loadConnectorResourceCatalog(state, agentId);
      }
      return loadAssistantRoster(state);
    },
    onInstallConnectorResource: (pluginId, installMode) => {
      const agentId =
        state.assistantSelectedId ??
        state.assistantRoster?.defaultId ??
        state.assistantRoster?.agents?.[0]?.id;
      if (agentId) {
        return installConnectorResource(state, agentId, pluginId, installMode);
      }
      return Promise.resolve();
    },
    onShowManualLogin: showManualLogin,
  });
}
