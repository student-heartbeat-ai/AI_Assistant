// Order words, status moves and money arithmetic, shared by the pages and the
// server. The server always works the money out again itself.

export const ORDER_TYPES = ["dine_in", "takeout", "delivery"] as const;
export type OrderType = (typeof ORDER_TYPES)[number];
export const TYPE_NAMES: Record<OrderType, string> = { dine_in: "Dine-in", takeout: "Takeout", delivery: "Delivery" };
export const isOrderType = (value: unknown): value is OrderType => (ORDER_TYPES as readonly unknown[]).includes(value);

export const STATUSES = ["new", "in_progress", "completed", "paid", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_NAMES: Record<Status, string> = { new: "New", in_progress: "In Progress", completed: "Completed", paid: "Paid", cancelled: "Cancelled" };

/** The columns of the Kitchen display. */
export const KITCHEN_STATUSES = ["new", "in_progress", "completed"] as const;
export type KitchenStatus = (typeof KITCHEN_STATUSES)[number];
export const isKitchenStatus = (value: unknown): value is KitchenStatus => (KITCHEN_STATUSES as readonly unknown[]).includes(value);

const ORDER = KITCHEN_STATUSES;

/** The kitchen moves an order one step forward, or back one step to undo. */
export const canMove = (from: Status, to: Status) => {
  const a = ORDER.indexOf(from as KitchenStatus);
  const b = ORDER.indexOf(to as KitchenStatus);
  return a >= 0 && b >= 0 && Math.abs(a - b) === 1;
};

/** Why a move is refused, in words for the screen. */
export const moveProblem = (from: Status, to: Status) =>
  from === to
    ? null
    : canMove(from, to)
      ? null
      : from === "paid" || from === "cancelled"
        ? `That order is ${STATUS_NAMES[from].toLowerCase()}.`
        : `${STATUS_NAMES[from]} cannot go straight to ${STATUS_NAMES[to]}. Move it one step at a time.`;

export const COMPLETED_MINUTES = 30;
export const ON_TIME_MINUTES = 10;
export const LATE_MINUTES = 15;

/** The timer's word. Always shown as text as well as colour. */
export const timerLabel = (minutes: number) => (minutes < ON_TIME_MINUTES ? "On time" : minutes <= LATE_MINUTES ? "Getting late" : "Late");

export const SPICE_LEVELS = ["Mild", "Medium", "Hot", "Extra hot"];

export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Tax added on top of an amount. */
export const taxOn = (amount: number, ratePercent: number) => round2((amount * ratePercent) / 100);

export const orderMoney = (lines: { quantity: number; unitPrice: number; optionsPrice: number }[], ratePercent: number) => {
  const subtotal = round2(lines.reduce((sum, l) => sum + (l.unitPrice + l.optionsPrice) * l.quantity, 0));
  const tax = taxOn(subtotal, ratePercent);
  return { subtotal, tax, total: round2(subtotal + tax) };
};

/** What is owed once a discount is taken off and the tip put on. The tax is worked out on what is left after the discount. */
export function payable(subtotal: number, ratePercent: number, discount: number, tip: number) {
  const taxable = round2(subtotal - discount);
  const tax = taxOn(taxable, ratePercent);
  const total = round2(taxable + tax);
  return { taxable, tax, total, due: round2(total + tip) };
}

/** Shares a discount over the lines in proportion to their value. The last line takes the rounding. */
export function allocate(discount: number, values: number[]) {
  const whole = values.reduce((a, b) => a + b, 0);
  let left = discount;
  return values.map((v, i) => {
    if (i === values.length - 1) return round2(left);
    const part = whole > 0 ? round2((discount * v) / whole) : 0;
    left = round2(left - part);
    return part;
  });
}

/** A typed money amount: zero or more, up to 2 decimals. Null if not one. */
export const parseMoney = (text: string) => (/^\d{1,8}(\.\d{1,2})?$/.test(text.trim()) ? Number(text.trim()) : null);
