import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  decryptLocalVaultValues,
  deleteLocalVaultValue,
  encryptLocalVaultValues,
  listLocalVaultIds,
  readLocalVaultFile,
  setLocalVaultValue,
} from "./local-vault.js";

describe("local vault", () => {
  it("round-trips encrypted values with the same passphrase", () => {
    const envelope = encryptLocalVaultValues({
      values: {
        "openai/api-key": "sk-secret-value",
        "user/pin": "1234",
      },
      passphrase: "correct horse battery staple",
    });

    expect(
      decryptLocalVaultValues({
        envelope,
        passphrase: "correct horse battery staple",
      }),
    ).toEqual({
      "openai/api-key": "sk-secret-value",
      "user/pin": "1234",
    });
  });

  it("fails closed with the wrong passphrase", () => {
    const envelope = encryptLocalVaultValues({
      values: { "openai/api-key": "sk-secret-value" },
      passphrase: "correct horse battery staple",
    });

    expect(() =>
      decryptLocalVaultValues({
        envelope,
        passphrase: "wrong passphrase",
      }),
    ).toThrow(/Failed to decrypt local vault/i);
  });

  it("persists encrypted vault files and lists ids", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bulge-vault-"));
    const vaultPath = path.join(dir, "secrets.vault.json");
    process.env.BULGE_VAULT_PASSPHRASE = "unit-test-passphrase";

    await setLocalVaultValue({
      path: vaultPath,
      id: "openai/api-key",
      value: "sk-secret-value",
    });
    await setLocalVaultValue({
      path: vaultPath,
      id: "user/pin",
      value: "1234",
    });

    await expect(listLocalVaultIds({ path: vaultPath })).resolves.toEqual([
      "openai/api-key",
      "user/pin",
    ]);
    await expect(readLocalVaultFile({ path: vaultPath })).resolves.toEqual({
      "openai/api-key": "sk-secret-value",
      "user/pin": "1234",
    });
  });

  it("deletes ids from encrypted vault files", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bulge-vault-"));
    const vaultPath = path.join(dir, "secrets.vault.json");
    process.env.BULGE_VAULT_PASSPHRASE = "unit-test-passphrase";

    await setLocalVaultValue({
      path: vaultPath,
      id: "openai/api-key",
      value: "sk-secret-value",
    });

    await expect(deleteLocalVaultValue({ path: vaultPath, id: "openai/api-key" })).resolves.toEqual(
      { changed: true, ids: [] },
    );
    await expect(readLocalVaultFile({ path: vaultPath })).resolves.toEqual({});
  });
});
