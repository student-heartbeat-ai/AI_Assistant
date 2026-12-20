// Password hashing, shared by the site and scripts/setup-db.mjs.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 200;

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = /** @type {Buffer} */ (await derive(password, salt, 64));
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

/** @param {string} password @param {string} stored */
export async function verifyPassword(password, stored) {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const key = /** @type {Buffer} */ (await derive(password, Buffer.from(salt, "hex"), expected.length));
  return timingSafeEqual(key, expected);
}
