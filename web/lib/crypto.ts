// AES-256-GCM encrypt/decrypt for secrets stored in tenant_config
// (Deepgram/Anthropic API keys) - see scripts/add_tenant_config.sql's
// header comment for the full storage model. Node's built-in `crypto`
// module, no extra dependency.
//
// ENCRYPTION_KEY must be a 64-character hex string (32 bytes) - the exact
// same value set as an env var on the Val Town val, since the val
// independently decrypts these to actually call Deepgram/Anthropic (see
// scripts/valtown_slack_val/lib/db.ts's loadTenantConfig). Generate one
// with `openssl rand -hex 32` (Git Bash / any POSIX shell - NOT cmd.exe,
// which doesn't have openssl) and set it in BOTH places; this file never
// generates or stores the key itself, only reads it.

import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // recommended IV length for GCM

function getKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY;
  if (!hex) {
    throw new Error("ENCRYPTION_KEY is not configured");
  }
  const key = Buffer.from(hex, "hex");
  if (key.length !== 32) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string (32 bytes)");
  }
  return key;
}

export interface EncryptedValue {
  ciphertext: Buffer; // encrypted bytes + GCM auth tag appended
  iv: Buffer;
}

/** Encrypt a plaintext secret. Returns the ciphertext (with auth tag appended) and the IV used. */
export function encryptSecret(plaintext: string): EncryptedValue {
  const key = getKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return { ciphertext: Buffer.concat([encrypted, authTag]), iv };
}

/** Decrypt a value produced by encryptSecret. Throws if the key is wrong or the data was tampered with. */
export function decryptSecret(ciphertext: Buffer, iv: Buffer): string {
  const key = getKey();
  const authTag = ciphertext.subarray(ciphertext.length - 16);
  const encrypted = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/** Last 4 characters of a secret, for masked display ("••••••••1a2b") - never the full value. */
export function last4(plaintext: string): string {
  return plaintext.slice(-4);
}
