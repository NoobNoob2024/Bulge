import {
  buildUsageHttpErrorSnapshot,
  buildUsageErrorSnapshot,
  fetchJson,
  parseFiniteNumber,
} from "./provider-usage.fetch.shared.js";
import { clampPercent, PROVIDER_LABELS } from "./provider-usage.shared.js";
import type { ProviderUsageSnapshot } from "./provider-usage.types.js";

type OpenRouterCreditsResponse = {
  data?: {
    total_credits?: number | string | null;
    total_usage?: number | string | null;
  };
};

export async function fetchOpenRouterUsage(
  apiKey: string,
  timeoutMs: number,
  fetchFn: typeof fetch,
): Promise<ProviderUsageSnapshot> {
  const res = await fetchJson(
    "https://openrouter.ai/api/v1/credits",
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    },
    timeoutMs,
    fetchFn,
  );

  if (!res.ok) {
    return buildUsageHttpErrorSnapshot({
      provider: "openrouter",
      status: res.status,
      tokenExpiredStatuses: [401, 403],
    });
  }

  const data = (await res.json()) as OpenRouterCreditsResponse;
  const totalCredits = parseFiniteNumber(data.data?.total_credits);
  const totalUsage = parseFiniteNumber(data.data?.total_usage);
  if (totalCredits === undefined && totalUsage === undefined) {
    return buildUsageErrorSnapshot("openrouter", "Missing credit data");
  }

  const balance = Math.max(0, totalCredits ?? 0);
  const used = Math.max(0, totalUsage ?? 0);
  const denominator = balance + used;
  const usedPercent = denominator > 0 ? clampPercent((used / denominator) * 100) : 0;

  return {
    provider: "openrouter",
    displayName: PROVIDER_LABELS.openrouter,
    windows: [{ label: "Credits", usedPercent }],
    plan: `$${balance.toFixed(2)} left · $${used.toFixed(2)} used`,
  };
}
