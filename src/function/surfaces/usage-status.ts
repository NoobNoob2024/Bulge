import { loadProviderUsageSummary } from "../../infra/provider-usage.js";

export async function buildUsageStatus() {
  return await loadProviderUsageSummary();
}
