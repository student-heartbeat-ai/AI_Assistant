// Recipe arithmetic shared by the pages and the server. Who may do what is in
// lib/auth/roles.ts.

export const PAYMENTS = ["cash", "card", "online"] as const;
export type Payment = (typeof PAYMENTS)[number];
export const PAYMENT_NAMES: Record<Payment, string> = { cash: "Cash", card: "Card", online: "Online" };

/** Units that can be turned into one another, with their size in the smallest one. */
const FAMILIES: Record<string, [string, number]> = {
  kg: ["weight", 1000],
  g: ["weight", 1],
  litre: ["volume", 1000],
  ml: ["volume", 1],
  dozen: ["count", 12],
  pieces: ["count", 1],
};

export const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Null when one unit cannot be turned into the other, such as tins into grams. */
export function convert(quantity: number, from: string, to: string) {
  if (from === to) return quantity;
  const a = FAMILIES[from];
  const b = FAMILIES[to];
  return a && b && a[0] === b[0] ? (quantity * a[1]) / b[1] : null;
}

/** The units a recipe may use for a stock item kept in `unit`, its own first. */
export const recipeUnits = (unit: string) => [unit, ...Object.keys(FAMILIES).filter((u) => u !== unit && convert(1, u, unit) !== null)];

export type Ingredient = {
  itemId: string;
  name: string;
  quantity: number;
  unit: string;
  itemUnit: string;
  itemActive: boolean;
  unitCost: number | null;
};

/** Why a product cannot be sold, or null when it can. */
export function recipeProblem(ingredients: Ingredient[]) {
  if (!ingredients.length) return "It has no recipe.";
  const removed = ingredients.find((i) => !i.itemActive);
  if (removed) return `${removed.name} was removed from stock.`;
  const mismatch = ingredients.find((i) => convert(i.quantity, i.unit, i.itemUnit) === null);
  return mismatch ? `${mismatch.name} is now kept in ${mismatch.itemUnit}, not ${mismatch.unit}.` : null;
}

/** Ingredient cost of one product. `complete` is false if any cost is not entered. */
export function recipeCost(ingredients: Pick<Ingredient, "quantity" | "unit" | "itemUnit" | "unitCost">[]) {
  let cost = 0;
  let complete = true;
  for (const i of ingredients) {
    const amount = convert(i.quantity, i.unit, i.itemUnit);
    if (amount === null || i.unitCost === null) complete = false;
    else cost += amount * i.unitCost;
  }
  return { cost, complete };
}
