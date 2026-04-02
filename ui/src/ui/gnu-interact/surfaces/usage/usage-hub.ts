import { html, nothing } from "lit";
import type { AppViewState } from "../../shell/app-view-state.ts";
import type { UsageProviderAuthEntry } from "./controllers/provider-auth.ts";
import type { UsageState } from "./controllers/usage.ts";
import { loadUsage } from "./controllers/usage.ts";
import { renderHubHero, renderHubSpotlightGrid } from "../../shared/hub-layout.ts";

type UsageHubProps = {
  state: AppViewState;
  debouncedLoadUsage: (state: UsageState) => void;
  onSaveProviderKey: (provider: string, value: string) => void;
  onReloadKeys: () => void;
};

type ProviderAccessOption = {
  key: string;
  label: string;
};

const PROVIDER_ACCESS_OPTIONS: ProviderAccessOption[] = [
  { key: "openai", label: "OpenAI" },
  { key: "anthropic", label: "Anthropic" },
  { key: "openrouter", label: "OpenRouter" },
  { key: "xai", label: "xAI" },
  { key: "groq", label: "Groq" },
  { key: "deepseek", label: "DeepSeek" },
  { key: "mistral", label: "Mistral" },
  { key: "moonshot", label: "Moonshot" },
  { key: "kimi", label: "Kimi" },
  { key: "azure", label: "Azure OpenAI" },
  { key: "ollama", label: "Ollama" },
  { key: "vercel-gateway", label: "Vercel Gateway" },
  { key: "together", label: "Together" },
  { key: "fireworks", label: "Fireworks" },
  { key: "google", label: "Google Gemini" },
];

function humanizeProviderKey(key: string) {
  return key
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function findProviderAccessOption(key: string): ProviderAccessOption | undefined {
  return PROVIDER_ACCESS_OPTIONS.find((entry) => entry.key === key);
}

function findProviderAuthEntry(entries: UsageProviderAuthEntry[], provider: string) {
  return entries.find((entry) => entry.provider === provider && entry.hasCredential);
}

function countAvailableModels(models: Array<{ available?: boolean }>) {
  return models.filter((entry) => entry.available !== false).length;
}

function buildUsageSparkline(values: number[], width = 240, height = 56) {
  if (values.length === 0 || values.every((value) => value <= 0)) {
    return null;
  }
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(max - min, 1);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => {
    const x = index * step;
    const y = height - ((value - min) / span) * height;
    return `${x},${y}`;
  });
  return { points: points.join(" "), width, height };
}

function formatCompactCurrency(value: number) {
  return value > 0 ? `$${value.toFixed(2)}` : "$0.00";
}

function formatCompactTokens(value: number) {
  if (value >= 1000) {
    return `${Math.round(value / 1000)}k`;
  }
  return `${value}`;
}

function describeUsageWindows(
  windows: Array<{ label: string; usedPercent: number; resetAt?: number }> | undefined,
) {
  if (!windows || windows.length === 0) {
    return "No API usage windows returned.";
  }
  return windows
    .map((window) => `${window.label} ${Math.round(window.usedPercent)}%`)
    .join(" · ");
}

function renderProviderKeyInput(
  label: string,
  hint: string,
  value: string,
  onInput: (event: Event) => void,
) {
  return html`
    <label style="display: grid; gap: 8px;">
      <span class="muted" style="font-size: 12px;">${label}</span>
      <input
        type="password"
        .value=${value}
        placeholder=${hint}
        style="width: 100%;"
        @input=${onInput}
      />
    </label>
  `;
}

export function renderUsageHub(props: UsageHubProps) {
  const state = props.state;
  const authEntries = state.usageProviderAuthEntries ?? [];
  const providerKeys = Array.from(
    new Set(authEntries.filter((entry) => entry.hasCredential).map((entry) => entry.provider)),
  );
  const remainingOptions = PROVIDER_ACCESS_OPTIONS.filter((option) => !providerKeys.includes(option.key));
  const configuredProviders = providerKeys.length;
  const fallbackDraftProvider = remainingOptions[0]?.key ?? providerKeys[0] ?? "openai";
  const draftProvider = remainingOptions.some((option) => option.key === state.usageKeyDraftProvider)
    ? state.usageKeyDraftProvider
    : fallbackDraftProvider;
  const draftOption =
    findProviderAccessOption(draftProvider) ??
    remainingOptions[0] ??
    PROVIDER_ACCESS_OPTIONS[0];
  const totalSpend = state.usageResult?.totals?.totalCost ?? 0;
  const totalTokens = state.usageResult?.totals?.totalTokens ?? 0;
  const sessionCount = state.usageResult?.sessions?.length ?? 0;
  const daily = (state.usageCostSummary?.daily ?? []).slice(-14);
  const dailySpendValues = daily.map((entry) => entry.totalCost ?? 0);
  const sparkline = buildUsageSparkline(dailySpendValues);
  const recentSessions = (state.usageResult?.sessions ?? []).slice(0, 8);
  const availableModelCount = countAvailableModels(state.chatModelCatalog ?? []);
  const apiUsageProviders = state.usageStatusSummary?.providers ?? [];

  return html`
    ${renderHubHero({
      eyebrow: "Usage + provider access",
      tone: "usage",
      title: "Usage",
      subtitle: "Add provider keys, unlock models, and keep usage visibility in one place.",
      actions: [
        {
          label: state.usageProviderAuthLoading ? "Loading…" : "Reload",
          disabled: state.usageProviderAuthLoading,
          onClick: props.onReloadKeys,
        },
      ],
      metrics: [
        { label: "Configured providers", value: configuredProviders, detail: "Saved in auth profiles" },
        { label: "Visible sessions", value: sessionCount, detail: "Current range" },
        { label: "Token volume", value: totalTokens ? `${Math.round(totalTokens / 1000)}k` : "0", detail: "Across visible sessions" },
        { label: "Spend", value: totalSpend ? `$${totalSpend.toFixed(2)}` : "$0.00", detail: "Current window" },
      ],
    })}
    ${renderHubSpotlightGrid([
      {
        label: "Auth profiles",
        value: configuredProviders,
        detail:
          configuredProviders > 0
            ? "Keys are stored through auth profiles and vault refs."
            : "No provider credentials stored yet.",
        tone: configuredProviders > 0 ? "ok" : "warn",
      },
      {
        label: "Available models",
        value: availableModelCount,
        detail:
          availableModelCount > 0
            ? "Chat availability is refreshed from the credentials above."
            : "No models unlocked yet.",
        tone: availableModelCount > 0 ? "accent" : "warn",
      },
      {
        label: "Gateway link",
        value: state.connected ? "linked" : "offline",
        detail: state.connected
          ? "Provider changes are writing to the live gateway workspace."
          : "Reconnect before adding or replacing provider keys.",
        tone: state.connected ? "ok" : "danger",
      },
    ])}
    <section class="card">
      <div class="card-title">Provider keys</div>
      <div class="card-sub">One provider at a time. Existing entries stay collapsed until you replace them.</div>
      <div style="display: grid; gap: 12px; margin-top: 16px;">
        ${
          providerKeys.length === 0
            ? html`<div class="muted">No provider keys added yet.</div>`
            : providerKeys.map((providerKey) => {
                const authEntry = findProviderAuthEntry(authEntries, providerKey);
                const label = `${humanizeProviderKey(providerKey)} API key`;
                const source = authEntry ? `auth profile: ${authEntry.profileId}` : "auth profile";
                return html`
                  <details
                    style="border: 1px solid var(--border); border-radius: var(--radius-md); padding: 14px 16px; background: var(--card);"
                  >
                    <summary style="cursor: pointer; font-weight: 500;">
                      ${label} · added
                    </summary>
                    <div style="display: grid; gap: 12px; margin-top: 12px;">
                      <div class="muted">Source: ${source}</div>
                      ${renderProviderKeyInput("Replace key", "Enter API key", "", () => undefined)}
                      <div class="row" style="justify-content: flex-end;">
                        <button
                          class="btn"
                          ?disabled=${state.usageProviderAuthSaving}
                          @click=${(event: Event) => {
                            const root = (event.currentTarget as HTMLElement).closest("details");
                            const input = root?.querySelector<HTMLInputElement>('input[type="password"]');
                            const value = input?.value?.trim() ?? "";
                            if (!value) {
                              return;
                            }
                            props.onSaveProviderKey(providerKey, value);
                            if (input) {
                              input.value = "";
                            }
                          }}
                        >
                          ${state.usageProviderAuthSaving ? "Saving…" : "Save key"}
                        </button>
                      </div>
                    </div>
                  </details>
                `;
              })
        }
        <div style="border: 1px solid var(--border); border-radius: var(--radius-md); padding: 16px; background: var(--card); display: grid; gap: 14px;">
          <div style="font-weight: 500;">Add key</div>
          ${
            remainingOptions.length === 0
              ? html`<div class="muted">All known direct-key providers are already configured here.</div>`
              : html`
                  <label style="display: grid; gap: 8px;">
                    <span class="muted" style="font-size: 12px;">Provider</span>
                    <select
                      .value=${draftProvider}
                      @change=${(event: Event) => {
                        state.usageKeyDraftProvider = (event.target as HTMLSelectElement).value;
                        state.usageKeyDraftValue = "";
                      }}
                    >
                      ${remainingOptions.map(
                        (option) => html`<option value=${option.key}>${option.label}</option>`,
                      )}
                    </select>
                  </label>
                  ${renderProviderKeyInput(
                    `${draftOption.label} API key`,
                    "Paste API key",
                    state.usageKeyDraftValue,
                    (event: Event) => {
                      state.usageKeyDraftValue = (event.target as HTMLInputElement).value;
                    },
                  )}
                  <div class="row" style="justify-content: flex-end;">
                    <button
                      class="btn"
                      ?disabled=${!state.usageKeyDraftValue.trim() || state.usageProviderAuthSaving}
                      @click=${() => {
                        props.onSaveProviderKey(draftProvider, state.usageKeyDraftValue.trim());
                        state.usageKeyDraftValue = "";
                      }}
                    >
                      ${state.usageProviderAuthSaving ? "Saving…" : "Add provider key"}
                    </button>
                  </div>
                `
          }
        </div>
      </div>
      <div class="muted" style="margin-top: 12px;">Saved keys update auth profiles first, then refresh chat model availability.</div>
      ${
        state.usageProviderAuthError
          ? html`<div class="muted" style="margin-top: 12px; color: var(--danger, #c43f2f);">${state.usageProviderAuthError}</div>`
          : nothing
      }
      <div style="margin-top: 18px;">
        <div class="card-title">Usage pulse</div>
        <div class="card-sub">Recent spend trend for the current filter window.</div>
        ${
          sparkline
            ? html`
                <svg
                  viewBox=${`0 0 ${sparkline.width} ${sparkline.height}`}
                  style="width: 100%; height: 72px; margin-top: 18px;"
                  aria-label="Usage trend"
                >
                  <polyline
                    fill="none"
                    stroke="currentColor"
                    stroke-width="3"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    points=${sparkline.points}
                  ></polyline>
                </svg>
              `
            : html`<div class="muted" style="margin-top: 18px;">No recent usage points yet.</div>`
        }
      </div>
      <div style="margin-top: 18px;">
        <div class="card-title">Provider API usage</div>
        <div class="card-sub">API-backed quota and credit windows for providers that expose them.</div>
        ${
          apiUsageProviders.length === 0
            ? html`<div class="muted" style="margin-top: 18px;">No API-backed provider usage is currently available.</div>`
            : html`
                <div class="list" style="margin-top: 16px;">
                  ${apiUsageProviders.map(
                    (provider) => html`
                      <div class="list-item">
                        <div class="list-title">${provider.displayName}</div>
                        <div class="muted">
                          ${provider.error
                            ? provider.error
                            : describeUsageWindows(provider.windows)}
                          ${provider.plan ? html` · ${provider.plan}` : nothing}
                        </div>
                      </div>
                    `,
                  )}
                </div>
              `
        }
      </div>
    </section>

    <section class="card">
      <div class="row" style="justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
        <div>
          <div class="card-title">Sessions</div>
          <div class="card-sub">Lightweight recent session view. Heavy reporting stays out of the main workspace.</div>
        </div>
        <button
          class="btn"
          data-testid="usage-refresh-button"
          ?disabled=${state.usageLoading}
          @click=${() => loadUsage(state)}
        >
          ${state.usageLoading ? "Refreshing…" : "Refresh usage"}
        </button>
      </div>
      ${
        state.usageError
          ? html`<div class="muted" style="margin-top: 16px; color: var(--danger, #c43f2f);">${state.usageError}</div>`
          : recentSessions.length === 0
            ? html`<div class="muted" style="margin-top: 16px;">No sessions in the current range.</div>`
            : html`
                <div class="list" style="margin-top: 16px;">
                  ${recentSessions.map(
                    (session) => html`
                      <div class="list-item">
                        <div class="list-title">${session.label || session.key}</div>
                        <div class="muted">
                          ${session.agentId || "unknown agent"} · ${session.channel || "no channel"} ·
                          ${formatCompactTokens(session.usage?.totalTokens ?? 0)} tokens ·
                          ${formatCompactCurrency(session.usage?.totalCost ?? 0)}
                        </div>
                      </div>
                    `,
                  )}
                </div>
              `
      }
    </section>
  `;
}
