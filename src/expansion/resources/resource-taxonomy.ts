export const CONNECTOR_RESOURCE_KINDS = [
  "connector",
  "provider",
  "app",
  "skill",
  "plugin-runtime",
] as const;

export type ConnectorResourceKind = (typeof CONNECTOR_RESOURCE_KINDS)[number];

export const CONNECTOR_RESOURCE_KIND_LABELS: Record<ConnectorResourceKind, string> = {
  connector: "Connector",
  provider: "Provider",
  app: "App",
  skill: "Skill",
  "plugin-runtime": "Plugin Runtime",
};

export const CONNECTOR_RESOURCE_KIND_DESCRIPTIONS: Record<ConnectorResourceKind, string> = {
  connector: "Owns live channel attachment and message transport surfaces.",
  provider: "Owns model, speech, media, or web-search provider execution surfaces.",
  app: "Owns installable application/tool surfaces exposed to operators or agents.",
  skill: "Owns packaged skill content and its install/eligibility lifecycle.",
  "plugin-runtime":
    "Owns plugin runtime support that is neither a connector, provider, nor app surface.",
};
