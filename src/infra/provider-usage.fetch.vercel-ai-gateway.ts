import {
  buildUsageHttpErrorSnapshot,
  buildUsageErrorSnapshot,
  fetchJson,
  parseFiniteNumber,
} from "./provider-usage.fetch.shared.js";
import { clampPercent, PROVIDER_LABELS } from "./provider-usage.shared.js";
import type { ProviderUsageSnapshot } from "./provider-usage.types.js";

type VercelCreditsResponse = {
  credits?: number | string | null;
  remaining?: number | string | null;
  total?: number | string | null;
  usage?: number | string | null;
  used?: number | string | null;
};

export async function fetchVercelAiGatewayUsage(
  apiKey: string,
  timeoutMs: number,
  fetchFn: typeof fetch,
): Promise<ProviderUsageSnapshot> {
  const res = await fetchJson(
    "https://api.vercel.com/v1/ai/gateway/credits",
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
      provider: "vercel-ai-gateway",
      status: res.status,
      tokenExpiredStatuses: [401, 403],
    });
  }

  const data = (await res.json()) as VercelCreditsResponse;
  const remaining =
    parseFiniteNumber(data.remaining) ?? parseFiniteNumber(data.credits) ?? parseFiniteNumber(data.total);
  const used = parseFiniteNumber(data.used) ?? parseFiniteNumber(data.usage) ?? 0;
  if (remaining === undefined && used === 0) {
    return buildUsageErrorSnapshot("vercel-ai-gateway", "Missing credit data");
  }

  const balance = Math.max(0, remaining ?? 0);
  const usedAmount = Math.max(0, used);
  const denominator = balance + usedAmount;
  const usedPercent = denominator > 0 ? clampPercent((usedAmount / denominator) * 100) : 0;

  return {
    provider: "vercel-ai-gateway",
    displayName: PROVIDER_LABELS["vercel-ai-gateway"],
    windows: [{ label: "Credits", usedPercent }],
    plan: `$${balance.toFixed(2)} left · $${usedAmount.toFixed(2)} used`,
  };
}
