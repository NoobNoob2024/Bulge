import { buildWorkspaceSkillStatus } from "../../agents/skills-status.js";
import type { OpenClawConfig } from "../../config/config.js";
import { getRemoteSkillEligibility } from "../../infra/skills-remote.js";
import type { PluginOwnershipState } from "../../expansion/resources/boundary.js";
import {
  classifyPluginCatalogEntity,
  type ConnectorCatalogEntityKind,
} from "../../expansion/resources/catalog-entity.js";
import { loadOptionalPackCatalog } from "../../expansion/resources/optional-pack-catalog.js";
import {
  CONNECTOR_RESOURCE_KINDS,
  CONNECTOR_RESOURCE_KIND_LABELS,
} from "../../expansion/resources/resource-taxonomy.js";
import type { PluginLifecycleStatus } from "../../plugins/lifecycle.js";
import { buildPluginStatusReport } from "./plugin-status.js";

export type ConnectorCatalogEntry =
  | {
      id: string;
      resourceId: string;
      label: string;
      description: string;
      runtimeId: string;
      pluginLifecycle: ReturnType<typeof buildPluginStatusReport>["plugins"][number]["lifecycle"];
      channels: string[];
      installOptions?: string[];
    }
  | {
      id: string;
      resourceId: string;
      label: string;
      description: string;
      runtimeId: string;
      pluginLifecycle: ReturnType<typeof buildPluginStatusReport>["plugins"][number]["lifecycle"];
      providers: string[];
      installOptions?: string[];
    }
  | {
      id: string;
      resourceId: string;
      label: string;
      description: string;
      runtimeId: string;
      pluginLifecycle: ReturnType<typeof buildPluginStatusReport>["plugins"][number]["lifecycle"];
      tools: string[];
      installOptions?: string[];
    }
  | {
      id: string;
      resourceId: string;
      label: string;
      description: string;
      runtimeId: string;
      pluginLifecycle: ReturnType<typeof buildPluginStatusReport>["plugins"][number]["lifecycle"];
      installOptions?: string[];
    }
  | {
      id: string;
      label: string;
      description: string;
      skillKey: string;
      bundled: boolean;
      eligible: boolean;
      disabled: boolean;
      blockedByAllowlist: boolean;
      installOptions: string[];
    };

export type ConnectorCatalogSection = {
  id: string;
  label: string;
  kind: ConnectorCatalogEntityKind;
  entries: ConnectorCatalogEntry[];
};

export type ConnectorCatalogReport = {
  sections: ConnectorCatalogSection[];
};

function buildOptionalPackLifecycle(kind: PluginOwnershipState): PluginLifecycleStatus {
  return {
    installState: "not-installed",
    activationState: "disabled",
    trustState: "untrusted",
    authorizationState: "not-applicable",
    runtimeState: "inactive",
    ownershipState: kind,
    artifactBoundary: "bundled-optional-pack",
    installSource: "bundled",
    installKind: "optional-pack",
    optionalPack: true,
  };
}

function resolveInstallOptions(defaultChoice: "npm" | "local"): string[] {
  return defaultChoice === "local" ? ["local", "npm"] : ["npm", "local"];
}

function buildPluginSections(params: {
  cfg: OpenClawConfig;
  workspaceDir: string;
}): ConnectorCatalogSection[] {
  const pluginStatus = buildPluginStatusReport({
    config: params.cfg,
    workspaceDir: params.workspaceDir,
  });
  return [
    {
      id: "connectors",
      label: CONNECTOR_RESOURCE_KIND_LABELS.connector,
      kind: "connector" as const,
      entries: pluginStatus.plugins
        .filter((plugin) => classifyPluginCatalogEntity(plugin) === "connector")
        .map((plugin) => ({
          id: plugin.id,
          resourceId: plugin.id,
          label: plugin.name,
          description: plugin.description ?? "Connector runtime",
          runtimeId: plugin.id,
          pluginLifecycle: plugin.lifecycle,
          channels: plugin.channelIds,
        })),
    },
    {
      id: "providers",
      label: CONNECTOR_RESOURCE_KIND_LABELS.provider,
      kind: "provider" as const,
      entries: pluginStatus.plugins
        .filter((plugin) => classifyPluginCatalogEntity(plugin) === "provider")
        .map((plugin) => ({
          id: plugin.id,
          resourceId: plugin.id,
          label: plugin.name,
          description: plugin.description ?? "Provider runtime",
          runtimeId: plugin.id,
          pluginLifecycle: plugin.lifecycle,
          providers: [
            ...plugin.providerIds,
            ...plugin.speechProviderIds,
            ...plugin.mediaUnderstandingProviderIds,
            ...plugin.webSearchProviderIds,
          ],
        })),
    },
    {
      id: "apps",
      label: CONNECTOR_RESOURCE_KIND_LABELS.app,
      kind: "app" as const,
      entries: pluginStatus.plugins
        .filter((plugin) => classifyPluginCatalogEntity(plugin) === "app")
        .map((plugin) => ({
          id: plugin.id,
          resourceId: plugin.id,
          label: plugin.name,
          description: plugin.description ?? "App runtime",
          runtimeId: plugin.id,
          pluginLifecycle: plugin.lifecycle,
          tools: plugin.toolNames,
        })),
    },
    {
      id: "plugin-runtimes",
      label: CONNECTOR_RESOURCE_KIND_LABELS["plugin-runtime"],
      kind: "plugin-runtime" as const,
      entries: pluginStatus.plugins
        .filter((plugin) => classifyPluginCatalogEntity(plugin) === "plugin-runtime")
        .map((plugin) => ({
          id: plugin.id,
          resourceId: plugin.id,
          label: plugin.name,
          description: plugin.description ?? "Plugin runtime",
          runtimeId: plugin.id,
          pluginLifecycle: plugin.lifecycle,
        })),
    },
  ].filter((section) => section.entries.length > 0);
}

function buildSkillSection(params: {
  cfg: OpenClawConfig;
  workspaceDir: string;
}): ConnectorCatalogSection | null {
  const skillsReport = buildWorkspaceSkillStatus(params.workspaceDir, {
    config: params.cfg,
    eligibility: { remote: getRemoteSkillEligibility() },
  });
  if (skillsReport.skills.length === 0) {
    return null;
  }
  return {
    id: "skills",
    label: CONNECTOR_RESOURCE_KIND_LABELS.skill,
    kind: "skill" as const,
    entries: skillsReport.skills.map((skill) => ({
      id: skill.skillKey,
      label: skill.name,
      description: skill.description,
      skillKey: skill.skillKey,
      bundled: skill.bundled,
      eligible: skill.eligible,
      disabled: skill.disabled,
      blockedByAllowlist: skill.blockedByAllowlist,
      installOptions: skill.install.map((entry) => entry.id),
    })),
  };
}

function mergeOptionalPackSections(sections: ConnectorCatalogSection[]): ConnectorCatalogSection[] {
  const byKind = new Map(sections.map((section) => [section.kind, section] as const));
  const seenPluginIds = new Set(
    sections.flatMap((section) =>
      section.entries.flatMap((entry) =>
        "resourceId" in entry && typeof entry.resourceId === "string" ? [entry.resourceId] : [],
      ),
    ),
  );

  for (const entry of loadOptionalPackCatalog()) {
    if (seenPluginIds.has(entry.pluginId)) {
      continue;
    }
    const kind = entry.ownershipState;
    const section =
      byKind.get(kind) ??
      ({
        id: `${kind}s`,
        label: CONNECTOR_RESOURCE_KIND_LABELS[kind],
        kind,
        entries: [],
      } satisfies ConnectorCatalogSection);
    if (!byKind.has(kind)) {
      byKind.set(kind, section);
    }
    section.entries.push({
      id: entry.pluginId,
      resourceId: entry.pluginId,
      label: entry.label,
      description: entry.description,
      runtimeId: entry.pluginId,
      pluginLifecycle: buildOptionalPackLifecycle(kind),
      installOptions: resolveInstallOptions(entry.install.defaultChoice),
      ...(kind === "connector" ? { channels: entry.channels } : {}),
      ...(kind === "provider" ? { providers: entry.providers } : {}),
      ...(kind === "app" ? { tools: [] } : {}),
    } as ConnectorCatalogEntry);
  }

  return Array.from(byKind.values()).filter((section) => section.entries.length > 0);
}

export function buildConnectorCatalogReport(params: {
  cfg: OpenClawConfig;
  workspaceDir: string;
}): ConnectorCatalogReport {
  const sections = mergeOptionalPackSections(buildPluginSections(params));
  const skillSection = buildSkillSection(params);
  if (skillSection) {
    sections.push(skillSection);
  }
  const orderedSections = sections.toSorted(
    (left, right) =>
      CONNECTOR_RESOURCE_KINDS.indexOf(left.kind) - CONNECTOR_RESOURCE_KINDS.indexOf(right.kind),
  );
  return { sections: orderedSections };
}
