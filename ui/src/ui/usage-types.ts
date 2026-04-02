import type {
  SessionUsageTimePoint as SharedSessionUsageTimePoint,
  SessionUsageTimeSeries as SharedSessionUsageTimeSeries,
} from "../../../src/core/shared/session-usage-timeseries-types.js";
import type { SessionsUsageResult as SharedSessionsUsageResult } from "../../../src/core/shared/usage-types.js";
import type {
  ProviderUsageSnapshot as SharedProviderUsageSnapshot,
  UsageSummary as SharedUsageSummary,
  UsageWindow as SharedUsageWindow,
} from "../../../src/infra/provider-usage.types.js";

export type SessionsUsageEntry = SharedSessionsUsageResult["sessions"][number];
export type SessionsUsageTotals = SharedSessionsUsageResult["totals"];
export type SessionsUsageResult = SharedSessionsUsageResult;

export type CostUsageDailyEntry = SessionsUsageTotals & { date: string };

export type CostUsageSummary = {
  updatedAt: number;
  days: number;
  daily: CostUsageDailyEntry[];
  totals: SessionsUsageTotals;
};

export type SessionUsageTimePoint = SharedSessionUsageTimePoint;

export type SessionUsageTimeSeries = SharedSessionUsageTimeSeries;

export type UsageWindow = SharedUsageWindow;
export type ProviderUsageSnapshot = SharedProviderUsageSnapshot;
export type UsageSummary = SharedUsageSummary;
