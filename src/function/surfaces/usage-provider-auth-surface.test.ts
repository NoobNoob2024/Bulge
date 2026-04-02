import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ensureAuthProfileStore,
  resolveApiKeyForProfile,
} from "../../agents/auth-profiles.js";
import { clearConfigCache, loadConfig } from "../../config/config.js";
import { withTempHomeConfig } from "../../config/test-helpers.js";
import { usageProviderAuthHandlers } from "./usage-provider-auth-surface.js";

describe("usageProviderAuthHandlers", () => {
  it("stores control-ui provider keys in vault refs instead of plaintext auth profiles", async () => {
    await withTempHomeConfig({}, async ({ home }) => {
      clearConfigCache();

      let ok: boolean | undefined;
      let payload: unknown;
      let error: unknown;
      await usageProviderAuthHandlers["usage.providerAuth.upsertApiKey"]({
        req: { type: "req", id: "req-1", method: "usage.providerAuth.upsertApiKey", params: {} },
        params: { provider: "google", key: "sk-google-control-ui" },
        client: null,
        isWebchatConnect: () => false,
        respond: (nextOk, nextPayload, nextError) => {
          ok = nextOk;
          payload = nextPayload;
          error = nextError;
        },
        context: {} as never,
      });

      expect(ok).toBe(true);
      expect(error).toBeUndefined();
      expect(payload).toMatchObject({
        provider: "google",
        profileId: "google:control-ui",
      });

      clearConfigCache();
      const cfg = loadConfig();
      expect(cfg.secrets?.providers?.["control-ui-vault"]).toMatchObject({
        source: "vault",
      });

      const vaultProvider = cfg.secrets?.providers?.["control-ui-vault"];
      if (!vaultProvider || vaultProvider.source !== "vault") {
        throw new Error("Expected control-ui-vault provider to be configured.");
      }

      const authPath = path.join(home, ".bulge", "agents", "main", "agent", "auth-profiles.json");
      const authStore = JSON.parse(await fs.readFile(authPath, "utf8")) as {
        profiles: Record<string, Record<string, unknown>>;
      };
      expect(authStore.profiles["google:control-ui"]).toMatchObject({
        type: "api_key",
        provider: "google",
        keyRef: {
          source: "vault",
          provider: "control-ui-vault",
          id: "providers/google/control-ui/api-key",
        },
      });
      expect(authStore.profiles["google:control-ui"].key).toBeUndefined();

      const vaultRaw = await fs.readFile(vaultProvider.path, "utf8");
      expect(vaultRaw).not.toContain("sk-google-control-ui");

      const store = ensureAuthProfileStore(undefined, { allowKeychainPrompt: false });
      const resolved = await resolveApiKeyForProfile({
        store,
        profileId: "google:control-ui",
      });
      expect(resolved?.apiKey).toBe("sk-google-control-ui");
    });
  });

  it("keeps control-ui keys bound to the dedicated vault provider even when another default vault exists", async () => {
    await withTempHomeConfig(
      {},
      async ({ home }) => {
        const existingVaultPath = path.join(home, ".bulge", "existing.vault.json");
        const existingPassphrasePath = path.join(home, ".bulge", "existing.vault.passphrase");
        await fs.mkdir(path.dirname(existingVaultPath), { recursive: true });
        await fs.writeFile(existingPassphrasePath, "existing-passphrase\n", "utf8");
        clearConfigCache();
        await fs.writeFile(
          path.join(home, ".bulge", "bulge.json"),
          `${JSON.stringify(
            {
              secrets: {
                providers: {
                  "existing-vault": {
                    source: "vault",
                    path: existingVaultPath,
                    passphraseFile: existingPassphrasePath,
                  },
                },
                defaults: { vault: "existing-vault" },
              },
            },
            null,
            2,
          )}\n`,
          "utf8",
        );
        clearConfigCache();

        let ok: boolean | undefined;
        let error: unknown;
        await usageProviderAuthHandlers["usage.providerAuth.upsertApiKey"]({
          req: { type: "req", id: "req-2", method: "usage.providerAuth.upsertApiKey", params: {} },
          params: { provider: "openai", key: "sk-openai-control-ui" },
          client: null,
          isWebchatConnect: () => false,
          respond: (nextOk, _nextPayload, nextError) => {
            ok = nextOk;
            error = nextError;
          },
          context: {} as never,
        });

        expect(ok).toBe(true);
        expect(error).toBeUndefined();

        const store = ensureAuthProfileStore(undefined, { allowKeychainPrompt: false });
        expect(store.profiles["openai:control-ui"]).toMatchObject({
          keyRef: {
            source: "vault",
            provider: "control-ui-vault",
            id: "providers/openai/control-ui/api-key",
          },
        });

        const resolved = await resolveApiKeyForProfile({
          store,
          profileId: "openai:control-ui",
        });
        expect(resolved?.apiKey).toBe("sk-openai-control-ui");
      },
    );
  });
});
