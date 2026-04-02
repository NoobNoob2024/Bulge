import type {
  MediaUnderstandingProviderPlugin,
  ProviderPlugin,
  SpeechProviderPlugin,
  WebSearchProviderPlugin,
} from "../types.js";
import {
  BUNDLED_MEDIA_UNDERSTANDING_PLUGIN_IDS,
  BUNDLED_PROVIDER_PLUGIN_IDS,
  BUNDLED_SPEECH_PLUGIN_IDS,
  BUNDLED_WEB_SEARCH_PLUGIN_CREDENTIALS,
  buildCapabilityContractRegistry,
  captureRegistrations,
  loadBundledRegistrablePlugins,
  type CapabilityContractEntry,
} from "./bundled-registry-core.js";

type ProviderContractEntry = CapabilityContractEntry<ProviderPlugin>;

type WebSearchProviderContractEntry = CapabilityContractEntry<WebSearchProviderPlugin> & {
  credentialValue: unknown;
};

type SpeechProviderContractEntry = CapabilityContractEntry<SpeechProviderPlugin>;
type MediaUnderstandingProviderContractEntry =
  CapabilityContractEntry<MediaUnderstandingProviderPlugin>;

type PluginRegistrationContractEntry = {
  pluginId: string;
  providerIds: string[];
  speechProviderIds: string[];
  mediaUnderstandingProviderIds: string[];
  webSearchProviderIds: string[];
  toolNames: string[];
};

const bundledProviderPlugins = await loadBundledRegistrablePlugins(BUNDLED_PROVIDER_PLUGIN_IDS);
const bundledWebSearchPlugins = (
  await loadBundledRegistrablePlugins(Object.keys(BUNDLED_WEB_SEARCH_PLUGIN_CREDENTIALS))
).map((plugin) => ({
  ...plugin,
  credentialValue:
    BUNDLED_WEB_SEARCH_PLUGIN_CREDENTIALS[
      plugin.id as keyof typeof BUNDLED_WEB_SEARCH_PLUGIN_CREDENTIALS
    ],
}));
const bundledSpeechPlugins = await loadBundledRegistrablePlugins(BUNDLED_SPEECH_PLUGIN_IDS);
const bundledMediaUnderstandingPlugins = await loadBundledRegistrablePlugins(
  BUNDLED_MEDIA_UNDERSTANDING_PLUGIN_IDS,
);

export const providerContractRegistry: ProviderContractEntry[] = buildCapabilityContractRegistry({
  plugins: bundledProviderPlugins,
  select: (captured) => captured.providers,
});

export const webSearchProviderContractRegistry: WebSearchProviderContractEntry[] =
  bundledWebSearchPlugins.flatMap((plugin) => {
    const captured = captureRegistrations(plugin);
    return captured.webSearchProviders.map((provider) => ({
      pluginId: plugin.id,
      provider,
      credentialValue: plugin.credentialValue,
    }));
  });

export const speechProviderContractRegistry: SpeechProviderContractEntry[] =
  buildCapabilityContractRegistry({
    plugins: bundledSpeechPlugins,
    select: (captured) => captured.speechProviders,
  });

export const mediaUnderstandingProviderContractRegistry: MediaUnderstandingProviderContractEntry[] =
  buildCapabilityContractRegistry({
    plugins: bundledMediaUnderstandingPlugins,
    select: (captured) => captured.mediaUnderstandingProviders,
  });

const bundledPluginRegistrationList = [
  ...new Map(
    [
      ...bundledProviderPlugins,
      ...bundledSpeechPlugins,
      ...bundledMediaUnderstandingPlugins,
      ...bundledWebSearchPlugins,
    ].map((plugin) => [plugin.id, plugin]),
  ).values(),
];

export const pluginRegistrationContractRegistry: PluginRegistrationContractEntry[] =
  bundledPluginRegistrationList.map((plugin) => {
    const captured = captureRegistrations(plugin);
    return {
      pluginId: plugin.id,
      providerIds: captured.providers.map((provider) => provider.id),
      speechProviderIds: captured.speechProviders.map((provider) => provider.id),
      mediaUnderstandingProviderIds: captured.mediaUnderstandingProviders.map(
        (provider) => provider.id,
      ),
      webSearchProviderIds: captured.webSearchProviders.map((provider) => provider.id),
      toolNames: captured.tools.map((tool) => tool.name),
    };
  });
