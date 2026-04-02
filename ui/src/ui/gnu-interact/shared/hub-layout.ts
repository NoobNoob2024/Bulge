import { html, nothing } from "lit";

type HubAction = {
  label: string;
  disabled?: boolean;
  primary?: boolean;
  onClick: () => void;
};

type HubMetric = {
  label: string;
  value: string | number;
  detail?: string;
};

export function renderHubHero(params: {
  title: string;
  subtitle: string;
  eyebrow?: string;
  tone?: "default" | "chat" | "usage" | "connect" | "connector";
  actions?: HubAction[];
  metrics?: HubMetric[];
}) {
  return html`
    <section class="card hub-hero ${params.tone ? `hub-hero--${params.tone}` : ""}">
      <div class="hub-hero__shell">
        <div class="hub-hero__copy">
          ${params.eyebrow ? html`<div class="hub-hero__eyebrow">${params.eyebrow}</div>` : nothing}
          <div class="card-title">${params.title}</div>
          <div class="card-sub">${params.subtitle}</div>
        </div>
        ${
          params.actions && params.actions.length > 0
            ? html`
                <div class="hub-hero__actions">
                  ${params.actions.map(
                    (action) => html`
                      <button
                        class="btn ${action.primary ? "primary" : ""}"
                        ?disabled=${action.disabled}
                        @click=${action.onClick}
                      >
                        ${action.label}
                      </button>
                    `,
                  )}
                </div>
            `
          : nothing
        }
      </div>
      ${
        params.metrics && params.metrics.length > 0
          ? html`
              <div class="hub-hero__metrics">
                ${params.metrics.map(
                  (metric) => html`
                    <div class="hub-hero__metric">
                      <span class="hub-hero__metric-label">${metric.label}</span>
                      <strong class="hub-hero__metric-value">${metric.value}</strong>
                      ${metric.detail ? html`<span class="hub-hero__metric-detail">${metric.detail}</span>` : nothing}
                    </div>
                  `,
                )}
              </div>
            `
          : nothing
      }
    </section>
  `;
}

export function renderHubErrorStack(errors: Array<string | null | undefined>) {
  const active = errors.filter((entry): entry is string => Boolean(entry && entry.trim()));
  if (active.length === 0) {
    return nothing;
  }
  return html`
    <section class="card">
      ${active.map(
        (message, index) => html`
          <div class="callout danger" style=${index === 0 ? nothing : "margin-top: 8px;"}>${message}</div>
        `,
      )}
    </section>
  `;
}

export function renderHubBoundaryNote(params: {
  title: string;
  detail: string;
  relatedLabel?: string;
  relatedCommand?: string;
}) {
  return html`
    <section class="card">
      <div class="callout hub-boundary-note">
        <strong class="hub-boundary-note__title">${params.title}</strong>
        <div class="hub-boundary-note__detail">${params.detail}</div>
        ${
          params.relatedCommand
            ? html`<div class="hub-boundary-note__related mono">
                ${params.relatedLabel ?? "Related"}: ${params.relatedCommand}
              </div>`
            : nothing
        }
      </div>
    </section>
  `;
}

export function renderHubSectionHeader(params: {
  title: string;
  subtitle: string;
  meta?: string;
  action?: HubAction;
}) {
  return html`
    <div class="hub-section-header">
      <div class="hub-section-header__copy">
        <div class="card-title">${params.title}</div>
        <div class="card-sub">${params.subtitle}</div>
      </div>
      ${
        params.action
          ? html`
              <button
                class="btn ${params.action.primary ? "primary" : ""}"
                ?disabled=${params.action.disabled}
                @click=${params.action.onClick}
              >
                ${params.action.label}
              </button>
            `
          : params.meta
            ? html`<div class="muted hub-section-header__meta">${params.meta}</div>`
            : nothing
      }
    </div>
  `;
}

export function renderHubSpotlightGrid(
  items: Array<{
    label: string;
    value: string | number;
    detail: string;
    tone?: "default" | "ok" | "warn" | "danger" | "accent";
  }>,
) {
  if (items.length === 0) {
    return nothing;
  }
  return html`
    <section class="hub-spotlight-grid">
      ${items.map(
        (item) => html`
          <article class="card hub-spotlight ${item.tone ? `hub-spotlight--${item.tone}` : ""}">
            <div class="hub-spotlight__label">${item.label}</div>
            <div class="hub-spotlight__value">${item.value}</div>
            <div class="hub-spotlight__detail">${item.detail}</div>
          </article>
        `,
      )}
    </section>
  `;
}
