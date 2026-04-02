import { DEFAULT_PROVIDER } from "../../agents/defaults.js";
import { buildAllowedModelSet } from "../../agents/model-selection.js";
import { loadConfig } from "../../config/config.js";
import {
  ErrorCodes,
  errorShape,
  formatValidationErrors,
  validateModelsListParams,
} from "../../gateway/protocol/index.js";
import type { GatewayRequestHandlers } from "../../gateway/server-methods/types.js";

export const modelsHandlers: GatewayRequestHandlers = {
  "models.list": async ({ params, respond, context }) => {
    if (!validateModelsListParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid models.list params: ${formatValidationErrors(validateModelsListParams.errors)}`,
        ),
      );
      return;
    }
    try {
      const catalog = await context.loadGatewayModelCatalog();
      const scope = params?.scope === "control-ui" ? "control-ui" : "default";
      const availableCatalog = catalog.filter((entry) => entry.available !== false);
      if (scope === "control-ui") {
        respond(true, { models: availableCatalog }, undefined);
        return;
      }
      const cfg = loadConfig();
      const { allowedCatalog } = buildAllowedModelSet({
        cfg,
        catalog,
        defaultProvider: DEFAULT_PROVIDER,
      });
      const visibleCatalog = (allowedCatalog.length > 0 ? allowedCatalog : catalog).filter(
        (entry) => entry.available !== false,
      );
      const models = visibleCatalog;
      respond(true, { models }, undefined);
    } catch (err) {
      respond(false, undefined, errorShape(ErrorCodes.UNAVAILABLE, String(err)));
    }
  },
};
