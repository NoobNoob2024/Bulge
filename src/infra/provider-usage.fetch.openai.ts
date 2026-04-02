import {
  buildUsageHttpErrorSnapshot,
  buildUsageErrorSnapshot,
  fetchJson,
  parseFiniteNumber,
} from "./provider-usage.fetch.shared.js";
import { PROVIDER_LABELS } from "./provider-usage.shared.js";
import type { ProviderUsageSnapshot } from "./provider-usage.types.js";

type OpenAICostBucket = {
  amount?: {
    value?: number | string | null;
    currency?: string | null;
  } | null;
  line_items?: Array<{
    amount?: {
      value?: number | string | null;
      currency?: string | null;
    } | null;
  }> | null;
};

type OpenAICostsResponse = {
  data?: OpenAICostBucket[] | null;
};

function sumBucketAmount(bucket: OpenAICostBucket): number {
  const direct = parseFiniteNumber(bucket.amount?.value);
  if (direct !== undefined) {
    return direct;
  }
  return (bucket.line_items ?? []).reduce((total, lineItem) => {
    return total + (parseFiniteNumber(lineItem.amount?.value) ?? 0);
  }, 0);
}

export async function fetchOpenAIUsage(
  apiKey: string,
  timeoutMs: number,
  fetchFn: typeof fetch,
): Promise<ProviderUsageSnapshot> {
  const endTime = Math.floor(Date.now() / 1000);
  const startTime = endTime - 30 * 24 * 60 * 60;
  const url = new URL("https://api.openai.com/v1/organization/costs");
  url.searchParams.set("start_time", String(startTime));
  url.searchParams.set("end_time", String(endTime));
  url.searchParams.set("bucket_width", "1d");
  url.searchParams.set("limit", "30");

  const res = await fetchJson(
    url.toString(),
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
      provider: "openai",
      status: res.status,
      tokenExpiredStatuses: [401, 403],
    });
  }

  const data = (await res.json()) as OpenAICostsResponse;
  const totalCost = (data.data ?? []).reduce((total, bucket) => total + sumBucketAmount(bucket), 0);
  if (!Number.isFinite(totalCost)) {
    return buildUsageErrorSnapshot("openai", "Missing cost data");
  }

  return {
    provider: "openai",
    displayName: PROVIDER_LABELS.openai,
    windows: [],
    plan: `$${totalCost.toFixed(2)} / last 30d`,
  };
}
