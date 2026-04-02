import {
  loadModelCatalog,
  type ModelCatalogEntry,
  resetModelCatalogCacheForTest,
} from "../agents/model-catalog.js";
import { resolveOpenClawAgentDir } from "../agents/agent-paths.js";
import { ensureAuthProfileStore, hasAvailableAuthForProvider } from "../agents/model-auth.js";
import { normalizeProviderIdForAuth } from "../agents/provider-id.js";
import { loadConfig } from "../config/config.js";

export type GatewayModelChoice = ModelCatalogEntry;

function getProviderAuthCandidates(provider: string): string[] {
  const normalized = normalizeProviderIdForAuth(provider);
  const candidates = new Set<string>();
  if (normalized) {
    candidates.add(normalized);
  }
  return Array.from(candidates);
}

// Test-only escape hatch: model catalog is cached at module scope for the
// process lifetime, which is fine for the real gateway daemon, but makes
// isolated unit tests harder. Keep this intentionally obscure.
export function __resetModelCatalogCacheForTest() {
  resetModelCatalogCacheForTest();
}

export async function loadGatewayModelCatalog(): Promise<GatewayModelChoice[]> {
  const config = loadConfig();
  const catalog = await loadModelCatalog({ config });
  const agentDir = resolveOpenClawAgentDir();
  const authStore = ensureAuthProfileStore(agentDir, { allowKeychainPrompt: false });
  const availabilityByProvider = new Map<string, boolean>();

  const isProviderAvailable = async (provider: string) => {
    const keys = getProviderAuthCandidates(provider);
    if (keys.length === 0) {
      return false;
    }
    const cacheKey = keys.join("|");
    const cached = availabilityByProvider.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
    let available = false;
    for (const candidate of keys) {
      if (
        await hasAvailableAuthForProvider({
          provider: candidate,
          cfg: config,
          store: authStore,
          agentDir,
        })
      ) {
        available = true;
        break;
      }
    }
    availabilityByProvider.set(cacheKey, available);
    return available;
  };

  return await Promise.all(
    catalog.map(async (entry) => ({
      ...entry,
      available: await isProviderAvailable(entry.provider),
    })),
  );
}
