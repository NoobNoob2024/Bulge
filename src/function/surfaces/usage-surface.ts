import { loadConfig } from "../../config/config.js";
import {
  __test as usageCostTest,
  buildUsageCost,
} from "../../function/surfaces/usage-cost.js";
import {
  __test as sessionsUsageTest,
  buildSessionsUsage,
  buildSessionsUsageLogs,
  buildSessionsUsageTimeseries,
} from "../../function/surfaces/sessions-usage.js";
import { buildUsageStatus } from "../../function/surfaces/usage-status.js";
import type {
  SessionUsageEntry,
  SessionsUsageAggregates,
  SessionsUsageResult,
} from "../../core/shared/usage-types.js";
import {
  ErrorCodes,
  errorShape,
  formatValidationErrors,
  validateSessionsUsageParams,
} from "../../gateway/protocol/index.js";
import type { GatewayRequestHandlers } from "../../gateway/server-methods/types.js";

// Exposed for unit tests (kept as a single export to avoid widening the public API surface).
export const __test = {
  ...usageCostTest,
  ...sessionsUsageTest,
};

export type { SessionUsageEntry, SessionsUsageAggregates, SessionsUsageResult };

export const usageHandlers: GatewayRequestHandlers = {
  "usage.status": async ({ respond }) => {
    const summary = await buildUsageStatus();
    respond(true, summary, undefined);
  },
  "usage.cost": async ({ respond, params }) => {
    const summary = await buildUsageCost({
      config: loadConfig(),
      startDate: params?.startDate,
      endDate: params?.endDate,
      days: params?.days,
      mode: params?.mode,
      utcOffset: params?.utcOffset,
    });
    respond(true, summary, undefined);
  },
  "sessions.usage": async ({ respond, params }) => {
    if (!validateSessionsUsageParams(params)) {
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          `invalid sessions.usage params: ${formatValidationErrors(validateSessionsUsageParams.errors)}`,
        ),
      );
      return;
    }
    try {
      const result = await buildSessionsUsage(params);
      respond(true, result, undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isInvalidSessionReference =
        message.startsWith("Invalid session reference:") ||
        message.startsWith("Invalid session key:");
      respond(
        false,
        undefined,
        errorShape(
          ErrorCodes.INVALID_REQUEST,
          isInvalidSessionReference ? message : `Failed to load session usage: ${message}`,
        ),
      );
    }
  },
  "sessions.usage.timeseries": async ({ respond, params }) => {
    const key = typeof params?.key === "string" ? params.key.trim() : null;
    if (!key) {
      respond(
        false,
        undefined,
        errorShape(ErrorCodes.INVALID_REQUEST, "key is required for timeseries"),
      );
      return;
    }

    let timeseries;
    try {
      timeseries = await buildSessionsUsageTimeseries({ key });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      respond(false, undefined, errorShape(ErrorCodes.INVALID_REQUEST, message));
      return;
    }

    if (!timeseries) {
      respond(
        false,
        undefined,
        errorShape(ErrorCodes.INVALID_REQUEST, `No transcript found for session: ${key}`),
      );
      return;
    }

    respond(true, timeseries, undefined);
  },
  "sessions.usage.logs": async ({ respond, params }) => {
    const key = typeof params?.key === "string" ? params.key.trim() : null;
    if (!key) {
      respond(false, undefined, errorShape(ErrorCodes.INVALID_REQUEST, "key is required for logs"));
      return;
    }

    const limit =
      typeof params?.limit === "number" && Number.isFinite(params.limit)
        ? Math.min(params.limit, 1000)
        : 200;
    try {
      const logs = await buildSessionsUsageLogs({ key, limit });
      respond(true, { logs: logs ?? [] }, undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      respond(false, undefined, errorShape(ErrorCodes.INVALID_REQUEST, message));
    }
  },
};
