import { Type } from "@sinclair/typebox";
import { CONNECTOR_RESOURCE_KINDS } from "../../../expansion/resources/resource-taxonomy.js";
import { NonEmptyString } from "./primitives.js";

export const ModelChoiceSchema = Type.Object(
  {
    id: NonEmptyString,
    name: NonEmptyString,
    provider: NonEmptyString,
    contextWindow: Type.Optional(Type.Integer({ minimum: 1 })),
    reasoning: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const AgentSummarySchema = Type.Object(
  {
    id: NonEmptyString,
    name: Type.Optional(NonEmptyString),
    identity: Type.Optional(
      Type.Object(
        {
          name: Type.Optional(NonEmptyString),
          theme: Type.Optional(NonEmptyString),
          emoji: Type.Optional(NonEmptyString),
          avatar: Type.Optional(NonEmptyString),
          avatarUrl: Type.Optional(NonEmptyString),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export const AgentsListParamsSchema = Type.Object({}, { additionalProperties: false });

export const AgentsListResultSchema = Type.Object(
  {
    defaultId: NonEmptyString,
    mainKey: NonEmptyString,
    scope: Type.Union([Type.Literal("per-sender"), Type.Literal("global")]),
    agents: Type.Array(AgentSummarySchema),
  },
  { additionalProperties: false },
);

export const AgentsCreateParamsSchema = Type.Object(
  {
    name: NonEmptyString,
    workspace: NonEmptyString,
    emoji: Type.Optional(Type.String()),
    avatar: Type.Optional(Type.String()),
  },
  { additionalProperties: false },
);

export const AgentsCreateResultSchema = Type.Object(
  {
    ok: Type.Literal(true),
    agentId: NonEmptyString,
    name: NonEmptyString,
    workspace: NonEmptyString,
  },
  { additionalProperties: false },
);

export const AgentsUpdateParamsSchema = Type.Object(
  {
    agentId: NonEmptyString,
    name: Type.Optional(NonEmptyString),
    workspace: Type.Optional(NonEmptyString),
    model: Type.Optional(NonEmptyString),
    avatar: Type.Optional(Type.String()),
  },
  { additionalProperties: false },
);

export const AgentsUpdateResultSchema = Type.Object(
  {
    ok: Type.Literal(true),
    agentId: NonEmptyString,
  },
  { additionalProperties: false },
);

export const AgentsDeleteParamsSchema = Type.Object(
  {
    agentId: NonEmptyString,
    deleteFiles: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const AgentsDeleteResultSchema = Type.Object(
  {
    ok: Type.Literal(true),
    agentId: NonEmptyString,
    removedBindings: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);

export const AgentsFileEntrySchema = Type.Object(
  {
    name: NonEmptyString,
    path: NonEmptyString,
    missing: Type.Boolean(),
    size: Type.Optional(Type.Integer({ minimum: 0 })),
    updatedAtMs: Type.Optional(Type.Integer({ minimum: 0 })),
    content: Type.Optional(Type.String()),
  },
  { additionalProperties: false },
);

export const AgentsFilesListParamsSchema = Type.Object(
  {
    agentId: NonEmptyString,
  },
  { additionalProperties: false },
);

export const AgentsFilesListResultSchema = Type.Object(
  {
    agentId: NonEmptyString,
    workspace: NonEmptyString,
    files: Type.Array(AgentsFileEntrySchema),
  },
  { additionalProperties: false },
);

export const AgentsFilesGetParamsSchema = Type.Object(
  {
    agentId: NonEmptyString,
    name: NonEmptyString,
  },
  { additionalProperties: false },
);

export const AgentsFilesGetResultSchema = Type.Object(
  {
    agentId: NonEmptyString,
    workspace: NonEmptyString,
    file: AgentsFileEntrySchema,
  },
  { additionalProperties: false },
);

export const AgentsFilesSetParamsSchema = Type.Object(
  {
    agentId: NonEmptyString,
    name: NonEmptyString,
    content: Type.String(),
  },
  { additionalProperties: false },
);

export const AgentsFilesSetResultSchema = Type.Object(
  {
    ok: Type.Literal(true),
    agentId: NonEmptyString,
    workspace: NonEmptyString,
    file: AgentsFileEntrySchema,
  },
  { additionalProperties: false },
);

export const ModelsListParamsSchema = Type.Object(
  {
    scope: Type.Optional(Type.Union([Type.Literal("default"), Type.Literal("control-ui")])),
  },
  { additionalProperties: false },
);

export const ModelsListResultSchema = Type.Object(
  {
    models: Type.Array(ModelChoiceSchema),
  },
  { additionalProperties: false },
);

export const SkillsStatusParamsSchema = Type.Object(
  {
    agentId: Type.Optional(NonEmptyString),
  },
  { additionalProperties: false },
);

export const SkillsBinsParamsSchema = Type.Object({}, { additionalProperties: false });

export const SkillsBinsResultSchema = Type.Object(
  {
    bins: Type.Array(NonEmptyString),
  },
  { additionalProperties: false },
);

export const SkillsInstallParamsSchema = Type.Object(
  {
    name: NonEmptyString,
    installId: NonEmptyString,
    timeoutMs: Type.Optional(Type.Integer({ minimum: 1000 })),
  },
  { additionalProperties: false },
);

export const SkillsUpdateParamsSchema = Type.Object(
  {
    skillKey: NonEmptyString,
    enabled: Type.Optional(Type.Boolean()),
    apiKey: Type.Optional(Type.String()),
    env: Type.Optional(Type.Record(NonEmptyString, Type.String())),
  },
  { additionalProperties: false },
);

export const ToolsCatalogParamsSchema = Type.Object(
  {
    agentId: Type.Optional(NonEmptyString),
    includePlugins: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const ConnectorCatalogParamsSchema = Type.Object(
  {
    agentId: Type.Optional(NonEmptyString),
  },
  { additionalProperties: false },
);

export const ConnectorInstallParamsSchema = Type.Object(
  {
    agentId: Type.Optional(NonEmptyString),
    resourceId: NonEmptyString,
    installMode: Type.Optional(Type.Union([Type.Literal("npm"), Type.Literal("local")])),
  },
  { additionalProperties: false },
);

export const ConnectorInstallResultSchema = Type.Object(
  {
    ok: Type.Literal(true),
    resourceId: NonEmptyString,
    runtimeId: NonEmptyString,
    installMode: Type.Union([Type.Literal("npm"), Type.Literal("local")]),
    message: NonEmptyString,
  },
  { additionalProperties: false },
);

export const ToolCatalogProfileSchema = Type.Object(
  {
    id: Type.Union([
      Type.Literal("minimal"),
      Type.Literal("coding"),
      Type.Literal("messaging"),
      Type.Literal("full"),
    ]),
    label: NonEmptyString,
  },
  { additionalProperties: false },
);

export const ToolCatalogEntrySchema = Type.Object(
  {
    id: NonEmptyString,
    label: NonEmptyString,
    description: Type.String(),
    source: Type.Union([Type.Literal("core"), Type.Literal("plugin")]),
    pluginId: Type.Optional(NonEmptyString),
    optional: Type.Optional(Type.Boolean()),
    defaultProfiles: Type.Array(
      Type.Union([
        Type.Literal("minimal"),
        Type.Literal("coding"),
        Type.Literal("messaging"),
        Type.Literal("full"),
      ]),
    ),
  },
  { additionalProperties: false },
);

export const PluginLifecycleStatusSchema = Type.Object(
  {
    installState: Type.Union([Type.Literal("not-installed"), Type.Literal("installed")]),
    activationState: Type.Union([Type.Literal("enabled"), Type.Literal("disabled")]),
    trustState: Type.Union([Type.Literal("trusted"), Type.Literal("untrusted")]),
    authorizationState: Type.Union([
      Type.Literal("not-applicable"),
      Type.Literal("authorized"),
      Type.Literal("unauthorized"),
    ]),
    runtimeState: Type.Union([
      Type.Literal("loaded"),
      Type.Literal("inactive"),
      Type.Literal("error"),
    ]),
    ownershipState: Type.Union([
      Type.Literal("connector"),
      Type.Literal("provider"),
      Type.Literal("app"),
      Type.Literal("plugin-runtime"),
    ]),
    artifactBoundary: Type.Union([
      Type.Literal("bundled-core"),
      Type.Literal("bundled-optional-pack"),
      Type.Literal("workspace-local"),
      Type.Literal("config-local"),
      Type.Literal("installed-npm"),
      Type.Literal("installed-archive"),
      Type.Literal("installed-path"),
      Type.Literal("installed-marketplace"),
      Type.Literal("global-unmanaged"),
    ]),
    installSource: Type.Union([
      Type.Literal("bundled"),
      Type.Literal("workspace"),
      Type.Literal("config"),
      Type.Literal("npm"),
      Type.Literal("archive"),
      Type.Literal("path"),
      Type.Literal("marketplace"),
      Type.Literal("global"),
    ]),
    installKind: Type.Union([
      Type.Literal("bundled"),
      Type.Literal("standard"),
      Type.Literal("optional-pack"),
    ]),
    optionalPack: Type.Boolean(),
  },
  { additionalProperties: false },
);

export const ToolCatalogGroupSchema = Type.Object(
  {
    id: NonEmptyString,
    label: NonEmptyString,
    source: Type.Union([Type.Literal("core"), Type.Literal("plugin")]),
    pluginId: Type.Optional(NonEmptyString),
    pluginLifecycle: Type.Optional(PluginLifecycleStatusSchema),
    tools: Type.Array(ToolCatalogEntrySchema),
  },
  { additionalProperties: false },
);

export const ToolsCatalogResultSchema = Type.Object(
  {
    agentId: NonEmptyString,
    profiles: Type.Array(ToolCatalogProfileSchema),
    groups: Type.Array(ToolCatalogGroupSchema),
  },
  { additionalProperties: false },
);

export const ConnectorCatalogEntrySchema = Type.Object(
  {
    id: NonEmptyString,
    resourceId: NonEmptyString,
    label: NonEmptyString,
    description: Type.String(),
    runtimeId: Type.Optional(NonEmptyString),
    skillKey: Type.Optional(NonEmptyString),
    pluginLifecycle: Type.Optional(PluginLifecycleStatusSchema),
    channels: Type.Optional(Type.Array(NonEmptyString)),
    providers: Type.Optional(Type.Array(NonEmptyString)),
    tools: Type.Optional(Type.Array(NonEmptyString)),
    bundled: Type.Optional(Type.Boolean()),
    eligible: Type.Optional(Type.Boolean()),
    disabled: Type.Optional(Type.Boolean()),
    blockedByAllowlist: Type.Optional(Type.Boolean()),
    installOptions: Type.Optional(Type.Array(NonEmptyString)),
  },
  { additionalProperties: false },
);

export const ConnectorCatalogSectionSchema = Type.Object(
  {
    id: NonEmptyString,
    label: NonEmptyString,
    kind: Type.Union(CONNECTOR_RESOURCE_KINDS.map((kind) => Type.Literal(kind))),
    entries: Type.Array(ConnectorCatalogEntrySchema),
  },
  { additionalProperties: false },
);

export const ConnectorCatalogResultSchema = Type.Object(
  {
    agentId: NonEmptyString,
    sections: Type.Array(ConnectorCatalogSectionSchema),
  },
  { additionalProperties: false },
);
