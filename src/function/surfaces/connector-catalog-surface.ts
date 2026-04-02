import {
  listAgentIds,
  resolveAgentWorkspaceDir,
  resolveDefaultAgentId,
} from "../../agents/agent-scope.js";
import { loadConfig, writeConfigFile } from "../../config/config.js";
import { loadOptionalPackCatalog } from "../../expansion/resources/optional-pack-catalog.js";
import { buildConnectorCatalogReport } from "../../function/resources/connector-catalog.js";
import { installConnectorCatalogResource } from "../../gnu-auto/resources/connector-install.js";
import { clearPluginDiscoveryCache } from "../../expansion/resources/discovery.js";
import { clearPluginLoaderCache } from "../../gnu-auto/plugins/loader.js";
import { clearPluginManifestRegistryCache } from "../../expansion/resources/manifest-registry.js";
import {
  ErrorCodes,
  errorShape,
  formatValidationErrors,
  validateConnectorCatalogParams,
  validateConnectorInstallParams,
} from "../../gateway/protocol/index.js";
import type {
  GatewayRequestHandlers,
  RespondFn,
} from "../../gateway/server-methods/types.js";

function resolveAgentIdOrRespondError(rawAgentId: unknown, respond: RespondFn) {
  const cfg = loadConfig();
  const knownAgents = listAgentIds(cfg);
  const requestedAgentId = typeof rawAgentId === "string" ? rawAgentId.trim() : "";
  const agentId = requestedAgentId || resolveDefaultAgentId(cfg);
  if (requestedAgentId && !knownAgents.includes(agentId)) {
    respond(
      false,
      undefined,
      errorShape(ErrorCodes.INVALID_REQUEST, `unknown agent id "${requestedAgentId}"`),
    );
    return null;
  }
  return { cfg, agentId };
}

export const connectorCatalogHandlers: GatewayRequestHandlers = {
  "connector.catalog": ({ params, respond }) => {
    if (!validateConnectorCatalogParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid connector.catalog params: ${formatValidationErrors(validateConnectorCatalogParams.errors)}`,
        ),
      );
      return;
    }
    const resolved = resolveAgentIdOrRespondError(params.agentId, respond);
    if (!resolved) {
      return;
    }
    const workspaceDir = resolveAgentWorkspaceDir(resolved.cfg, resolved.agentId);
    const { sections } = buildConnectorCatalogReport({
      cfg: resolved.cfg,
      workspaceDir,
    });

    respond(
      true,
      {
        agentId: resolved.agentId,
        sections,
      },
      undefined,
    );
  },
  "connector.install": async ({ params, respond }) => {
    if (!validateConnectorInstallParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid connector.install params: ${formatValidationErrors(validateConnectorInstallParams.errors)}`,
        ),
      );
      return;
    }
    const resolved = resolveAgentIdOrRespondError(params.agentId, respond);
    if (!resolved) {
      return;
    }
    const resourceId = params.resourceId.trim();
    const entry = loadOptionalPackCatalog().find((candidate) => candidate.pluginId === resourceId);
    if (!entry) {
      respond(
        false,
        undefined,
        errorShape(ErrorCodes.INVALID_REQUEST, `unknown installable resource "${resourceId}"`),
      );
      return;
    }
    const result = await installConnectorCatalogResource({
      cfg: resolved.cfg,
      entry,
      workspaceDir: resolveAgentWorkspaceDir(resolved.cfg, resolved.agentId),
      mode: params.installMode,
    });
    if (!result.ok) {
      respond(false, undefined, errorShape(ErrorCodes.UNAVAILABLE, result.error));
      return;
    }
    await writeConfigFile(result.config);
    clearPluginDiscoveryCache();
    clearPluginLoaderCache();
    clearPluginManifestRegistryCache();
    respond(
      true,
      {
        ok: true,
        resourceId: entry.pluginId,
        runtimeId: result.pluginId,
        installMode: result.mode,
        message: result.message,
      },
      undefined,
    );
  },
};
