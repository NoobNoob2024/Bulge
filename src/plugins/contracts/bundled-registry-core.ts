import { pathToFileURL } from "node:url";
import { resolveOpenClawPackageRootSync } from "../../infra/openclaw-root.js";
import { createCapturedPluginRegistration } from "../../test-utils/plugin-registration.js";
import { discoverOpenClawPlugins } from "../../expansion/resources/discovery.js";
import { loadPluginManifest } from "../manifest.js";

export type RegistrablePlugin = {
  id: string;
  register: (api: ReturnType<typeof createCapturedPluginRegistration>["api"]) => void;
};

export type CapabilityContractEntry<T> = {
  pluginId: string;
  provider: T;
};

export const BUNDLED_PROVIDER_PLUGIN_IDS = [
  "anthropic",
  "byteplus",
  "cloudflare-ai-gateway",
  "copilot-proxy",
  "github-copilot",
  "google",
  "huggingface",
  "kilocode",
  "kimi",
  "minimax",
  "mistral",
  "modelstudio",
  "moonshot",
  "nvidia",
  "ollama",
  "opencode-go",
  "opencode",
  "openai",
  "openrouter",
  "qianfan",
  "qwen-portal-auth",
  "sglang",
  "synthetic",
  "together",
  "venice",
  "vercel-ai-gateway",
  "vllm",
  "volcengine",
  "xai",
  "xiaomi",
  "zai",
] as const;

export const BUNDLED_WEB_SEARCH_PLUGIN_CREDENTIALS = {
  brave: "BSA-test",
  firecrawl: "fc-test",
  google: "AIza-test",
  moonshot: "sk-test",
  perplexity: "pplx-test",
  xai: "xai-test",
} as const satisfies Record<string, unknown>;

export const BUNDLED_SPEECH_PLUGIN_IDS = ["elevenlabs", "microsoft", "openai"] as const;

export const BUNDLED_MEDIA_UNDERSTANDING_PLUGIN_IDS = [
  "anthropic",
  "google",
  "minimax",
  "mistral",
  "moonshot",
  "openai",
  "zai",
] as const;

export function resolvePluginModuleExport(moduleExport: unknown): RegistrablePlugin | null {
  const resolved =
    moduleExport &&
    typeof moduleExport === "object" &&
    "default" in (moduleExport as Record<string, unknown>)
      ? (moduleExport as { default: unknown }).default
      : moduleExport;
  if (
    resolved &&
    typeof resolved === "object" &&
    typeof (resolved as { id?: unknown }).id === "string" &&
    typeof (resolved as { register?: unknown }).register === "function"
  ) {
    return resolved as RegistrablePlugin;
  }
  return null;
}

export async function loadBundledRegistrablePlugins(
  pluginIds: readonly string[],
): Promise<RegistrablePlugin[]> {
  const requested = new Set(pluginIds);
  const packageRoot = resolveOpenClawPackageRootSync({ moduleUrl: import.meta.url });
  const discoveryEnv =
    packageRoot && process.env.NODE_ENV !== "production"
      ? {
          ...process.env,
          BULGE_BUNDLED_PLUGINS_DIR: `${packageRoot}/extensions`,
        }
      : process.env;
  const discovered = discoverOpenClawPlugins({ env: discoveryEnv });
  const seen = new Set<string>();
  const loaded: RegistrablePlugin[] = [];

  for (const candidate of discovered.candidates) {
    if (candidate.origin !== "bundled" || candidate.packageManifest?.install) {
      continue;
    }
    const manifest = loadPluginManifest(candidate.rootDir, false);
    if (!manifest.ok || !requested.has(manifest.manifest.id) || seen.has(manifest.manifest.id)) {
      continue;
    }
    const loadedModule = resolvePluginModuleExport(
      await import(pathToFileURL(candidate.source).href),
    );
    if (!loadedModule) {
      throw new Error(
        `bundled plugin contract registry could not load registrable plugin from ${candidate.source}`,
      );
    }
    if (loadedModule.id !== manifest.manifest.id) {
      throw new Error(
        `bundled plugin contract registry id mismatch: manifest=${manifest.manifest.id} runtime=${loadedModule.id}`,
      );
    }
    seen.add(loadedModule.id);
    loaded.push(loadedModule);
  }

  const missing = pluginIds.filter((pluginId) => !seen.has(pluginId));
  if (missing.length > 0) {
    throw new Error(
      `bundled plugin contract registry missing required bundled plugins: ${missing.join(", ")}`,
    );
  }

  return loaded;
}

export function captureRegistrations(plugin: RegistrablePlugin) {
  const captured = createCapturedPluginRegistration();
  plugin.register(captured.api);
  return captured;
}

export function buildCapabilityContractRegistry<T>(params: {
  plugins: RegistrablePlugin[];
  select: (captured: ReturnType<typeof createCapturedPluginRegistration>) => T[];
}): CapabilityContractEntry<T>[] {
  return params.plugins.flatMap((plugin) => {
    const captured = captureRegistrations(plugin);
    return params.select(captured).map((provider) => ({
      pluginId: plugin.id,
      provider,
    }));
  });
}
