import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { resolveOpenClawAgentDir } from "../../agents/agent-paths.js";
import {
  ensureAuthProfileStore,
  resolveApiKeyForProfile,
  upsertAuthProfileWithLock,
  type AuthProfileCredential,
} from "../../agents/auth-profiles.js";
import { normalizeProviderIdForAuth } from "../../agents/provider-id.js";
import { loadConfig, writeConfigFile } from "../../config/config.js";
import { setLocalVaultValue } from "../../core/security/local-vault.js";
import { ErrorCodes, errorShape } from "../../gateway/protocol/index.js";
import type { GatewayRequestHandlers } from "../../gateway/server-methods/types.js";

const CONTROL_UI_VAULT_PROVIDER = "control-ui-vault";
const CONTROL_UI_VAULT_PASSPHRASE_BYTES = 32;

type UsageProviderAuthEntry = {
  provider: string;
  profileId: string;
  type: AuthProfileCredential["type"];
  hasCredential: boolean;
  email: string | null;
};

function listUsageProviderAuthEntries(): UsageProviderAuthEntry[] {
  const agentDir = resolveOpenClawAgentDir();
  const store = ensureAuthProfileStore(agentDir, { allowKeychainPrompt: false });
  return Object.entries(store.profiles)
    .map(([profileId, credential]) => ({
      provider: normalizeProviderIdForAuth(credential.provider),
      profileId,
      type: credential.type,
      hasCredential:
        (credential.type === "api_key" && Boolean(credential.key || credential.keyRef)) ||
        (credential.type === "token" && Boolean(credential.token || credential.tokenRef)) ||
        credential.type === "oauth",
      email: typeof credential.email === "string" ? credential.email : null,
    }))
    .filter((entry) => entry.hasCredential)
    .toSorted((a, b) => a.provider.localeCompare(b.provider));
}

function resolveControlUiVaultPaths(agentDir: string) {
  const secretsDir = path.join(agentDir, "secrets");
  return {
    secretsDir,
    vaultPath: path.join(secretsDir, "control-ui.vault.json"),
    passphraseFile: path.join(secretsDir, "control-ui.vault.passphrase"),
  };
}

async function ensureControlUiVaultPassphraseFile(pathname: string): Promise<void> {
  await fs.mkdir(path.dirname(pathname), { recursive: true, mode: 0o700 });
  try {
    const stat = await fs.lstat(pathname);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error("control-ui vault passphrase path must be a regular file");
    }
    return;
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err?.code !== "ENOENT") {
      throw error;
    }
  }
  const passphrase = randomBytes(CONTROL_UI_VAULT_PASSPHRASE_BYTES).toString("base64url");
  await fs.writeFile(pathname, `${passphrase}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
}

async function ensureControlUiVaultProvider(agentDir: string): Promise<string> {
  const cfg = loadConfig();
  const { vaultPath, passphraseFile } = resolveControlUiVaultPaths(agentDir);
  await ensureControlUiVaultPassphraseFile(passphraseFile);

  const existing = cfg.secrets?.providers?.[CONTROL_UI_VAULT_PROVIDER];
  const nextCfg = {
    ...cfg,
    secrets: {
      ...cfg.secrets,
      providers: {
        ...cfg.secrets?.providers,
        [CONTROL_UI_VAULT_PROVIDER]: {
          source: "vault" as const,
          path: vaultPath,
          passphraseFile,
        },
      },
      defaults: cfg.secrets?.defaults?.vault
        ? { ...cfg.secrets?.defaults }
        : { ...cfg.secrets?.defaults, vault: CONTROL_UI_VAULT_PROVIDER },
    },
  };

  const changed =
    !existing ||
    existing.source !== "vault" ||
    existing.path !== vaultPath ||
    existing.passphraseFile !== passphraseFile ||
    !cfg.secrets?.defaults?.vault;

  if (changed) {
    await writeConfigFile(nextCfg);
  }
  return CONTROL_UI_VAULT_PROVIDER;
}

async function saveProviderKeyToControlUiVault(params: {
  agentDir: string;
  provider: string;
  key: string;
}): Promise<{ providerAlias: string; refId: string }> {
  const providerAlias = await ensureControlUiVaultProvider(params.agentDir);
  const { vaultPath, passphraseFile } = resolveControlUiVaultPaths(params.agentDir);
  const refId = `providers/${params.provider}/control-ui/api-key`;
  await setLocalVaultValue({
    path: vaultPath,
    passphraseFile,
    id: refId,
    value: params.key,
  });
  return { providerAlias, refId };
}

export const usageProviderAuthHandlers: GatewayRequestHandlers = {
  "usage.providerAuth.list": async ({ respond }) => {
    try {
      respond(true, { entries: listUsageProviderAuthEntries() }, undefined);
    } catch (err) {
      respond(false, undefined, errorShape(ErrorCodes.UNAVAILABLE, String(err)));
    }
  },
  "usage.providerAuth.upsertApiKey": async ({ params, respond }) => {
    const provider =
      typeof params.provider === "string" ? normalizeProviderIdForAuth(params.provider) : "";
    const key = typeof params.key === "string" ? params.key.trim() : "";
    if (!provider) {
      respond(false, undefined, errorShape(ErrorCodes.INVALID_REQUEST, "provider is required"));
      return;
    }
    if (!key) {
      respond(false, undefined, errorShape(ErrorCodes.INVALID_REQUEST, "key is required"));
      return;
    }
    try {
      const agentDir = resolveOpenClawAgentDir();
      const profileId = `${provider}:control-ui`;
      const { providerAlias, refId } = await saveProviderKeyToControlUiVault({
        agentDir,
        provider,
        key,
      });
      await upsertAuthProfileWithLock({
        agentDir,
        profileId,
        credential: {
          type: "api_key",
          provider,
          keyRef: {
            source: "vault",
            provider: providerAlias,
            id: refId,
          },
        },
      });
      const store = ensureAuthProfileStore(agentDir, { allowKeychainPrompt: false });
      const resolved = await resolveApiKeyForProfile({
        store,
        profileId,
        agentDir,
      });
      if (!resolved || resolved.apiKey !== key) {
        throw new Error("control-ui vault key could not be resolved after write");
      }
      respond(
        true,
        {
          provider,
          profileId,
          entries: listUsageProviderAuthEntries(),
        },
        undefined,
      );
    } catch (err) {
      respond(false, undefined, errorShape(ErrorCodes.UNAVAILABLE, String(err)));
    }
  },
};
