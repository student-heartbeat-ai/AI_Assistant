// Stock words and checks shared by the pages and the server actions. Who may see
// costs and which branches is in lib/auth/roles.ts.

export const RECORD_KINDS = ["used", "received", "wasted", "count"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
export type MovementKind = RecordKind | "opening" | "edited" | "removed" | "restored";

export const KIND_NAMES: Record<MovementKind, string> = {
  opening: "Added",
  received: "Received",
  used: "Used",
  wasted: "Wasted",
  count: "Counted",
  edited: "Details changed",
  removed: "Removed",
  restored: "Restored",
};

export const isRecordKind = (value: string): value is RecordKind => (RECORD_KINDS as readonly string[]).includes(value);

/** "tins" is priced per "tin". */
export const oneUnit = (unit: string) => unit.replace(/s$/, "");

export type StockStatus = "out" | "low" | "ok";

export const stockStatus = (item: { quantity: number; reorderLevel: number }): StockStatus =>
  item.quantity === 0 ? "out" : item.quantity <= item.reorderLevel ? "low" : "ok";

/** A typed quantity: zero or more, up to 3 decimals. Null if it is not one. */
export const parseQuantity = (text: string) => (/^\d{1,7}(\.\d{1,3})?$/.test(text.trim()) ? Number(text.trim()) : null);
/** A typed cost: zero or more, up to 2 decimals. */
export const parseCost = (text: string) => (/^\d{1,8}(\.\d{1,2})?$/.test(text.trim()) ? Number(text.trim()) : null);
