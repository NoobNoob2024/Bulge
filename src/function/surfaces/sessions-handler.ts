import {
  assertSessionMutationAllowed,
  buildSessionMessages,
  buildSessionsCompact,
  buildSessionsDelete,
  buildSessionsList,
  buildSessionsPatch,
  buildSessionsPreview,
  buildSessionsReset,
  buildSessionsResolve,
} from "../../function/surfaces/sessions-surface.js";
import {
  ErrorCodes,
  errorShape,
  validateSessionsCompactParams,
  validateSessionsDeleteParams,
  validateSessionsListParams,
  validateSessionsPatchParams,
  validateSessionsPreviewParams,
  validateSessionsResetParams,
  validateSessionsResolveParams,
} from "../../gateway/protocol/index.js";
import { GATEWAY_CLIENT_IDS } from "../../gateway/protocol/client-info.js";
import type {
  GatewayClient,
  GatewayRequestHandlers,
} from "../../gateway/server-methods/types.js";
import { assertValidParams } from "../../gateway/server-methods/validation.js";

function mapSessionSurfaceError(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    "message" in error &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    return error as { code: string; message: string; details?: unknown };
  }
  const message = error instanceof Error ? error.message : String(error);
  return errorShape(ErrorCodes.INVALID_REQUEST, message);
}

export const sessionsHandlers: GatewayRequestHandlers = {
  "sessions.list": ({ params, respond }) => {
    if (!assertValidParams(params, validateSessionsListParams, "sessions.list", respond)) {
      return;
    }
    const result = buildSessionsList(params);
    respond(true, result, undefined);
  },
  "sessions.preview": ({ params, respond }) => {
    if (!assertValidParams(params, validateSessionsPreviewParams, "sessions.preview", respond)) {
      return;
    }
    respond(true, buildSessionsPreview(params), undefined);
  },
  "sessions.resolve": async ({ params, respond }) => {
    if (!assertValidParams(params, validateSessionsResolveParams, "sessions.resolve", respond)) {
      return;
    }
    const resolved = await buildSessionsResolve(params);
    if (!resolved.ok) {
      respond(false, undefined, resolved.error);
      return;
    }
    respond(true, { ok: true, key: resolved.key }, undefined);
  },
  "sessions.patch": async ({ params, respond, context, client, isWebchatConnect }) => {
    if (!assertValidParams(params, validateSessionsPatchParams, "sessions.patch", respond)) {
      return;
    }
    try {
      assertSessionMutationAllowed({ action: "patch", client, isWebchatConnect });
      const applied = await buildSessionsPatch({
        patch: params,
        loadGatewayModelCatalog: context.loadGatewayModelCatalog,
        bypassModelAllowlist: client?.connect?.client.id === GATEWAY_CLIENT_IDS.CONTROL_UI,
        modelOverrideSource:
          client?.connect?.client.id === GATEWAY_CLIENT_IDS.CONTROL_UI ? "control-ui" : undefined,
      });
      if (!applied.ok) {
        respond(false, undefined, applied.error);
        return;
      }
      respond(true, applied, undefined);
    } catch (error) {
      respond(false, undefined, mapSessionSurfaceError(error));
    }
  },
  "sessions.reset": async ({ params, respond }) => {
    if (!assertValidParams(params, validateSessionsResetParams, "sessions.reset", respond)) {
      return;
    }
    const result = await buildSessionsReset(params);
    if (!result.ok) {
      respond(false, undefined, result.error);
      return;
    }
    respond(true, { ok: true, key: result.key, entry: result.entry }, undefined);
  },
  "sessions.delete": async ({ params, respond, client, isWebchatConnect }) => {
    if (!assertValidParams(params, validateSessionsDeleteParams, "sessions.delete", respond)) {
      return;
    }
    try {
      assertSessionMutationAllowed({ action: "delete", client, isWebchatConnect });
      respond(true, await buildSessionsDelete(params), undefined);
    } catch (error) {
      respond(false, undefined, mapSessionSurfaceError(error));
    }
  },
  "sessions.get": ({ params, respond }) => {
    try {
      respond(true, buildSessionMessages(params), undefined);
    } catch (error) {
      respond(false, undefined, mapSessionSurfaceError(error));
    }
  },
  "sessions.compact": async ({ params, respond }) => {
    if (!assertValidParams(params, validateSessionsCompactParams, "sessions.compact", respond)) {
      return;
    }
    try {
      respond(true, await buildSessionsCompact(params), undefined);
    } catch (error) {
      respond(false, undefined, mapSessionSurfaceError(error));
    }
  },
};
