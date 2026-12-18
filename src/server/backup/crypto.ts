import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../config/env";

/**
 * Backup cryptography.
 *
 *  - Backup files are AES-256-GCM encrypted with a random per-school key.
 *    Layout: MAGIC(8) | keyId(8) | iv(12) | tag(16) | ciphertext. MAGIC+keyId
 *    are authenticated (AAD), so any changed byte makes decryption fail.
 *  - The per-school key, Gmail app passwords and Google refresh tokens are
 *    "sealed" (AES-256-GCM) with the server master key before being stored.
 *  - The recovery key file is the per-school key itself, for opening backups
 *    on another server (where the master key differs) or after losing the DB.
 */
const MAGIC = Buffer.from("SCBKP1\0\0", "latin1");
const HEADER_LEN = MAGIC.length + 8 + 12 + 16;
export const RECOVERY_KEY_TYPE = "schoolconnect-backup-key";

export class BackupCryptoError extends Error {}

function masterKey(): Buffer {
  const material = env.backup.masterKey || `backup-master:${env.jwtSecret}`;
  return createHash("sha256").update(material).digest();
}

export function sha256Hex(data: Buffer | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** Short public identifier of a key: lets a backup say which key opens it without revealing it. */
export function keyIdOf(key: Buffer): string {
  return createHash("sha256").update("keyid:").update(key).digest().subarray(0, 8).toString("hex");
}

export function generateBackupKey(): Buffer {
  return randomBytes(32);
}

/* ---------------------------- sealing secrets ---------------------------- */

export function seal(plain: string | Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", masterKey(), iv);
  const ct = Buffer.concat([c.update(typeof plain === "string" ? Buffer.from(plain, "utf8") : plain), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64")}`;
}

export function unsealBuffer(sealed: string): Buffer {
  if (!sealed?.startsWith("v1:")) throw new BackupCryptoError("Unknown sealed value");
  const raw = Buffer.from(sealed.slice(3), "base64");
  try {
    const d = createDecipheriv("aes-256-gcm", masterKey(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]);
  } catch {
    throw new BackupCryptoError("Stored secret cannot be unlocked (server master key changed?)");
  }
}

export function unseal(sealed: string): string {
  return unsealBuffer(sealed).toString("utf8");
}

/* ----------------------------- backup files ------------------------------ */

export function encryptBackup(plain: Buffer | Uint8Array, key: Buffer): Buffer {
  const keyId = Buffer.from(keyIdOf(key), "hex");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.concat([MAGIC, keyId]));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, keyId, iv, c.getAuthTag(), ct]);
}

/** Reads the key id from an encrypted backup without decrypting it. */
export function readBackupKeyId(file: Buffer): string {
  if (file.length <= HEADER_LEN || !file.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new BackupCryptoError("This is not a SchoolConnect backup file (.zip.enc)");
  }
  return file.subarray(MAGIC.length, MAGIC.length + 8).toString("hex");
}

export function decryptBackup(file: Buffer, key: Buffer): Buffer {
  const keyId = readBackupKeyId(file);
  if (!timingSafeEqual(Buffer.from(keyId, "hex"), Buffer.from(keyIdOf(key), "hex"))) {
    throw new BackupCryptoError("This backup was encrypted with a different key. Select the recovery key file of the school/server it was made on.");
  }
  let o = MAGIC.length + 8;
  const iv = file.subarray(o, (o += 12));
  const tag = file.subarray(o, (o += 16));
  try {
    const d = createDecipheriv("aes-256-gcm", key, iv);
    d.setAAD(file.subarray(0, MAGIC.length + 8));
    d.setAuthTag(tag);
    return Buffer.concat([d.update(file.subarray(o)), d.final()]);
  } catch {
    throw new BackupCryptoError("The backup file is damaged or has been modified (integrity check failed)");
  }
}

/* --------------------------- recovery key file --------------------------- */

export interface RecoveryKeyFile {
  type: typeof RECOVERY_KEY_TYPE;
  version: 1;
  schoolId: string;
  schoolName: string;
  keyId: string;
  key: string; // base64
  createdAt: string;
}

export function buildRecoveryKeyFile(key: Buffer, school: { id: string; name: string }, createdAt: Date): RecoveryKeyFile {
  return {
    type: RECOVERY_KEY_TYPE,
    version: 1,
    schoolId: school.id,
    schoolName: school.name,
    keyId: keyIdOf(key),
    key: key.toString("base64"),
    createdAt: createdAt.toISOString(),
  };
}

export function parseRecoveryKeyFile(raw: Buffer | string): Buffer {
  let json: Partial<RecoveryKeyFile>;
  try {
    json = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
  } catch {
    throw new BackupCryptoError("The recovery key file is not valid (.key)");
  }
  if (json?.type !== RECOVERY_KEY_TYPE || typeof json.key !== "string") {
    throw new BackupCryptoError("The recovery key file is not valid (.key)");
  }
  const key = Buffer.from(json.key, "base64");
  if (key.length !== 32 || (json.keyId && json.keyId !== keyIdOf(key))) {
    throw new BackupCryptoError("The recovery key file is damaged");
  }
  return key;
}
