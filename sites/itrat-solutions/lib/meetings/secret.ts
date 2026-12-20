// Passcodes that admins can read again. The key is in the environment, not the
// database, so a copy of the database alone does not reveal them.
import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key() {
  const value = process.env.MEETING_PASSCODE_KEY?.trim();
  return value ? createHash("sha256").update(value).digest() : null;
}

/** `bound` ties the result to one meeting and hash. Null if no key is set. */
export function seal(passcode: string, bound: string) {
  const k = key();
  if (!k) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv).setAAD(Buffer.from(bound));
  const data = Buffer.concat([cipher.update(passcode, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** Null if there is nothing kept, or it no longer belongs to the passcode in use. */
export function unseal(sealed: string | null, bound: string) {
  const k = key();
  if (!k || !sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12), { authTagLength: 16 })
      .setAAD(Buffer.from(bound))
      .setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
