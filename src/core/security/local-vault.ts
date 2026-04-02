import fs from "node:fs/promises";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import path from "node:path";

const DEFAULT_SCRYPT_COST = 16384;
const DEFAULT_SCRYPT_BLOCK_SIZE = 8;
const DEFAULT_SCRYPT_PARALLELIZATION = 1;
const KEY_BYTES = 32;
const IV_BYTES = 12;

export type LocalVaultEnvelope = {
  version: 1;
  cipher: "aes-256-gcm";
  kdf: {
    name: "scrypt";
    salt: string;
    cost: number;
    blockSize: number;
    parallelization: number;
  };
  iv: string;
  authTag: string;
  ciphertext: string;
};

export type LocalVaultFileOptions = {
  path: string;
  passphrase?: string;
  passphraseEnv?: string;
  passphraseFile?: string;
};

function encodeBase64(value: Uint8Array): string {
  return Buffer.from(value).toString("base64");
}

function decodeBase64(value: string, label: string): Buffer {
  try {
    return Buffer.from(value, "base64");
  } catch {
    throw new Error(`Invalid ${label} in local vault envelope.`);
  }
}

function deriveKey(passphrase: string, params: LocalVaultEnvelope["kdf"]): Buffer {
  return scryptSync(passphrase, decodeBase64(params.salt, "salt"), KEY_BYTES, {
    N: params.cost,
    r: params.blockSize,
    p: params.parallelization,
  });
}

async function resolveLocalVaultPassphrase(options: LocalVaultFileOptions): Promise<string> {
  const envName = options.passphraseEnv?.trim() || "BULGE_VAULT_PASSPHRASE";
  const envValue = process.env[envName];
  if (typeof envValue === "string" && envValue.length > 0) {
    return envValue;
  }
  if (typeof options.passphrase === "string" && options.passphrase.length > 0) {
    return options.passphrase;
  }
  if (typeof options.passphraseFile === "string" && options.passphraseFile.trim().length > 0) {
    const fileValue = await fs.readFile(path.resolve(options.passphraseFile), "utf8");
    const trimmed = fileValue.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  throw new Error(
    `Local vault passphrase is required. Set ${envName}, passphrase, or passphraseFile.`,
  );
}

async function ensureWritableVaultPath(pathname: string): Promise<string> {
  const resolved = path.resolve(pathname);
  const dir = path.dirname(resolved);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    const stat = await fs.lstat(resolved);
    if (stat.isSymbolicLink()) {
      throw new Error("Local vault path must not be a symlink.");
    }
    if (!stat.isFile()) {
      throw new Error("Local vault path must be a regular file.");
    }
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err?.code !== "ENOENT") {
      throw error;
    }
  }
  return resolved;
}

async function writeAtomicUtf8File(pathname: string, contents: string): Promise<void> {
  const dir = path.dirname(pathname);
  const basename = path.basename(pathname);
  const temp = path.join(
    dir,
    `.${basename}.${process.pid}.${Date.now().toString(36)}.${randomBytes(4).toString("hex")}.tmp`,
  );
  await fs.writeFile(temp, `${contents.trimEnd()}\n`, { encoding: "utf8", mode: 0o600 });
  await fs.rename(temp, pathname);
}

export function encryptLocalVaultValues(params: {
  values: Record<string, unknown>;
  passphrase: string;
}): LocalVaultEnvelope {
  const salt = randomBytes(16);
  const iv = randomBytes(IV_BYTES);
  const kdf = {
    name: "scrypt" as const,
    salt: encodeBase64(salt),
    cost: DEFAULT_SCRYPT_COST,
    blockSize: DEFAULT_SCRYPT_BLOCK_SIZE,
    parallelization: DEFAULT_SCRYPT_PARALLELIZATION,
  };
  const key = deriveKey(params.passphrase, kdf);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(params.values), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    version: 1,
    cipher: "aes-256-gcm",
    kdf,
    iv: encodeBase64(iv),
    authTag: encodeBase64(authTag),
    ciphertext: encodeBase64(ciphertext),
  };
}

export function decryptLocalVaultValues(params: {
  envelope: LocalVaultEnvelope;
  passphrase: string;
}): Record<string, unknown> {
  const { envelope } = params;
  if (envelope.version !== 1 || envelope.cipher !== "aes-256-gcm" || envelope.kdf.name !== "scrypt") {
    throw new Error("Unsupported local vault envelope.");
  }
  const key = deriveKey(params.passphrase, envelope.kdf);
  const decipher = createDecipheriv("aes-256-gcm", key, decodeBase64(envelope.iv, "iv"));
  decipher.setAuthTag(decodeBase64(envelope.authTag, "authTag"));
  let plaintext: Buffer;
  try {
    plaintext = Buffer.concat([
      decipher.update(decodeBase64(envelope.ciphertext, "ciphertext")),
      decipher.final(),
    ]);
  } catch {
    throw new Error("Failed to decrypt local vault with the supplied passphrase.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext.toString("utf8"));
  } catch {
    throw new Error("Local vault decrypted, but plaintext was not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Local vault payload must be a JSON object.");
  }
  return parsed as Record<string, unknown>;
}

export async function readLocalVaultFile(
  options: LocalVaultFileOptions,
): Promise<Record<string, unknown>> {
  const resolved = await ensureWritableVaultPath(options.path);
  const passphrase = await resolveLocalVaultPassphrase(options);
  try {
    const raw = await fs.readFile(resolved, "utf8");
    if (!raw.trim()) {
      return {};
    }
    const parsed = JSON.parse(raw) as LocalVaultEnvelope;
    return decryptLocalVaultValues({
      envelope: parsed,
      passphrase,
    });
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err?.code === "ENOENT") {
      return {};
    }
    throw error;
  }
}

export async function writeLocalVaultFile(
  options: LocalVaultFileOptions & { values: Record<string, unknown> },
): Promise<void> {
  const resolved = await ensureWritableVaultPath(options.path);
  const passphrase = await resolveLocalVaultPassphrase(options);
  const envelope = encryptLocalVaultValues({
    values: options.values,
    passphrase,
  });
  await writeAtomicUtf8File(resolved, JSON.stringify(envelope, null, 2));
}

export async function setLocalVaultValue(
  options: LocalVaultFileOptions & { id: string; value: unknown },
): Promise<{ changed: boolean; ids: string[] }> {
  const values = await readLocalVaultFile(options);
  const prior = values[options.id];
  const changed = JSON.stringify(prior) !== JSON.stringify(options.value);
  if (changed) {
    values[options.id] = options.value;
    await writeLocalVaultFile({
      ...options,
      values,
    });
  }
  return { changed, ids: Object.keys(values).toSorted() };
}

export async function deleteLocalVaultValue(
  options: LocalVaultFileOptions & { id: string },
): Promise<{ changed: boolean; ids: string[] }> {
  const values = await readLocalVaultFile(options);
  if (!Object.prototype.hasOwnProperty.call(values, options.id)) {
    return { changed: false, ids: Object.keys(values).toSorted() };
  }
  delete values[options.id];
  await writeLocalVaultFile({
    ...options,
    values,
  });
  return { changed: true, ids: Object.keys(values).toSorted() };
}

export async function listLocalVaultIds(options: LocalVaultFileOptions): Promise<string[]> {
  const values = await readLocalVaultFile(options);
  return Object.keys(values).toSorted();
}
