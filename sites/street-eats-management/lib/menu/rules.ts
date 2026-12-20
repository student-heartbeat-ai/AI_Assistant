// Words and checks for the menu pages and server actions.

export const PURPOSES = ["spice", "addon", "removal"] as const;
export type Purpose = (typeof PURPOSES)[number];
export const PURPOSE_NAMES: Record<Purpose, string> = { spice: "Spice level", addon: "Add-ons", removal: "Removals" };
export const isPurpose = (value: unknown): value is Purpose => (PURPOSES as readonly unknown[]).includes(value);

export const MAX_IMAGE_BYTES = 500 * 1024;

/** What the file really is, from its first bytes. The name and the type the browser reports are not trusted. */
export function imageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const at = (i: number, ...values: number[]) => values.every((v, k) => bytes[i + k] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}
