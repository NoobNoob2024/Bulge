import { html, nothing } from "lit";
import type { ConnectorSkillMessageMap } from "./controllers/skills.ts";
import type { ConnectorCatalogResult, SkillStatusReport } from "../../../types.ts";
import {
  renderHubErrorStack,
  renderHubHero,
  renderHubSectionHeader,
  renderHubSpotlightGrid,
} from "../../shared/hub-layout.ts";
import { renderSkills } from "./skills.ts";

type ConnectorHubProps = {
  connected: boolean;
  skillsLoading: boolean;
  skillsReport: SkillStatusReport | null;
  skillsError: string | null;
  skillsFilter: string;
  skillEdits: Record<string, string>;
  skillMessages: ConnectorSkillMessageMap;
  skillsBusyKey: string | null;
  connectorCatalogLoading: boolean;
  connectorCatalogError: string | null;
  connectorCatalogResult: ConnectorCatalogResult | null;
  connectorResourceBusyKey: string | null;
  connectorResourceMessages: Record<string, { kind: "success" | "error"; message: string }>;
  onRefreshSkills: () => void;
  onSkillFilterChange: (next: string) => void;
  onToggleSkill: (skillKey: string, enabled: boolean) => void;
  onEditSkillKey: (skillKey: string, value: string) => void;
  onSaveSkillKey: (skillKey: string) => void;
  onInstallSkill: (skillKey: string, name: string, installId: string) => void;
  onRefreshConnectorCatalog: () => void;
  onInstallConnectorResource: (pluginId: string, installMode?: "npm" | "local") => Promise<void>;
  onShowManualLogin: (channels: string[]) => void;
};

function findSection(result: ConnectorCatalogResult | null, kind: string) {
  return (result?.sections ?? []).find((section) => section.kind === kind);
}

function countSectionEntries(result: ConnectorCatalogResult | null, kind: string) {
  return findSection(result, kind)?.entries.length ?? 0;
}

function countInstallableEntries(result: ConnectorCatalogResult | null) {
  return (result?.sections ?? [])
    .flatMap((section) => section.entries)
    .filter(
      (entry) =>
        "resourceId" in entry &&
        Boolean(entry.resourceId) &&
        (entry.installOptions?.length ?? 0) > 0 &&
        entry.pluginLifecycle?.installState === "not-installed",
    ).length;
}

function countTrustedEntries(result: ConnectorCatalogResult | null) {
  return (result?.sections ?? [])
    .flatMap((section) => section.entries)
    .filter((entry) => "pluginLifecycle" in entry && entry.pluginLifecycle?.trustState === "trusted")
    .length;
}

function formatPluginLifecycle(
  entry: NonNullable<ConnectorCatalogResult>["sections"][number]["entries"][number],
) {
  const lifecycle = entry.pluginLifecycle;
  if (!lifecycle) {
    return [];
  }
  return [
    lifecycle.ownershipState,
    lifecycle.installState,
    lifecycle.activationState,
    lifecycle.trustState,
    lifecycle.authorizationState,
    lifecycle.runtimeState,
    lifecycle.artifactBoundary,
  ];
}

export function renderConnectorHub(props: ConnectorHubProps) {
  const pluginSections = (props.connectorCatalogResult?.sections ?? []).filter(
    (section) => section.kind !== "skill",
  );
  const installableCount = countInstallableEntries(props.connectorCatalogResult);
  const trustedCount = countTrustedEntries(props.connectorCatalogResult);
  const skillCount = countSectionEntries(props.connectorCatalogResult, "skill");

  return html`
    ${renderHubHero({
      eyebrow: "Installable resources",
      tone: "connector",
      title: "Connector",
      subtitle:
        "Install reviewed packs, inspect trust state, then finish sign-in only for the channels you actually want.",
      actions: [
        {
          label: props.connectorCatalogLoading ? "Refreshing…" : "Refresh catalog",
          disabled: props.connectorCatalogLoading,
          onClick: props.onRefreshConnectorCatalog,
        },
      ],
      metrics: [
        {
          label: "Connectors",
          value: countSectionEntries(props.connectorCatalogResult, "connector"),
        },
        {
          label: "Providers",
          value: countSectionEntries(props.connectorCatalogResult, "provider"),
        },
        { label: "Apps", value: countSectionEntries(props.connectorCatalogResult, "app") },
        { label: "Skills", value: skillCount },
      ],
    })}
    ${renderHubSpotlightGrid([
      {
        label: "Installable packs",
        value: installableCount,
        detail:
          installableCount > 0
            ? "Optional packs are available to install directly from this resource surface."
            : "No additional optional packs are waiting to be installed.",
        tone: installableCount > 0 ? "accent" : "ok",
      },
      {
        label: "Trusted resources",
        value: trustedCount,
        detail: "Trust is tracked separately from install and enable state.",
        tone: trustedCount > 0 ? "ok" : "warn",
      },
      {
        label: "Skill layer",
        value: skillCount,
        detail: "Packaged skills stay here with installability, readiness, and key state.",
        tone: "accent",
      },
    ])}

    ${renderHubErrorStack([props.connectorCatalogError])}
    <section class="card">
      <div class="callout">
        Public skills and connectors are not trusted by default. Install only reviewed packs, then finish sign-in explicitly per channel.
      </div>
    </section>

    <section class="card">
      ${pluginSections.map(
        (section) => html`
          ${renderHubSectionHeader({
            title: section.label,
            subtitle: `Resource kind: ${section.kind}`,
            meta: `${section.entries.length} entries`,
          })}
          <div class="list" style="margin-top: 16px; margin-bottom: 24px;">
            ${
              section.entries.length === 0
                ? html`<div class="muted">No ${section.kind} resources exposed yet.</div>`
                : section.entries.map((entry) => {
                    const canInstall =
                      !!entry.resourceId &&
                      (entry.installOptions?.length ?? 0) > 0 &&
                      entry.pluginLifecycle?.installState === "not-installed";
                    const isBusy = props.connectorResourceBusyKey === entry.resourceId;
                    const message = entry.resourceId
                      ? props.connectorResourceMessages[entry.resourceId]
                      : undefined;
                    return html`
                      <div class="list-item">
                        <div class="list-main">
                          <div class="list-title">${entry.label || entry.id}</div>
                          <div class="list-sub">
                            ${entry.description}
                            ${entry.resourceId ? html` · resource:${entry.resourceId}` : nothing}
                            ${entry.runtimeId ? html` · runtime:${entry.runtimeId}` : nothing}
                            ${entry.channels?.length ? html` · ${entry.channels.length} channels` : nothing}
                            ${entry.providers?.length ? html` · ${entry.providers.length} providers` : nothing}
                            ${entry.tools?.length ? html` · ${entry.tools.length} tools` : nothing}
                            ${
                              entry.pluginLifecycle
                                ? html` · ${formatPluginLifecycle(entry).join(" / ")}`
                                : nothing
                            }
                          </div>
                          ${
                            message
                              ? html`<div class="muted">${message.kind}: ${message.message}</div>`
                              : nothing
                          }
                        </div>
                        <div class="list-meta">
                          ${
                            entry.pluginLifecycle
                              ? html`<span class="muted">${entry.pluginLifecycle.artifactBoundary}</span>`
                              : nothing
                          }
                          ${
                            canInstall
                              ? html`
                                  <button
                                    class="button"
                                    ?disabled=${isBusy}
                                    @click=${() => props.onInstallConnectorResource(entry.resourceId)}
                                  >
                                    ${isBusy ? "Installing…" : "Install optional pack"}
                                  </button>
                                `
                              : nothing
                          }
                          ${
                            entry.channels?.length
                              ? html`
                                  <button
                                    class="button"
                                    @click=${() => props.onShowManualLogin(entry.channels ?? [])}
                                  >
                                    Show sign-in steps
                                  </button>
                                `
                              : nothing
                          }
                        </div>
                      </div>
                    `;
                  })
            }
          </div>
        `,
      )}
    </section>

    ${renderSkills({
      connected: props.connected,
      loading: props.skillsLoading,
      report: props.skillsReport,
      error: props.skillsError,
      filter: props.skillsFilter,
      edits: props.skillEdits,
      busyKey: props.skillsBusyKey,
      messages: props.skillMessages,
      onFilterChange: props.onSkillFilterChange,
      onRefresh: props.onRefreshSkills,
      onToggle: props.onToggleSkill,
      onEdit: props.onEditSkillKey,
      onSaveKey: props.onSaveSkillKey,
      onInstall: props.onInstallSkill,
    })}
  `;
}
