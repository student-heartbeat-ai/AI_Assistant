// What is left out of a purchase before it is sent to someone who may not see
// costs or money owed.
import type { Purchase } from "./store";

/** Nothing about what has or has not been paid. The total is what they typed. */
export const withoutMoney = (p: Purchase): Purchase => ({ ...p, paid: 0, overdue: false, dueDate: null });
/** For an open order, whose prices someone else entered. */
export const withoutPrices = (p: Purchase): Purchase => ({ ...withoutMoney(p), total: 0, lines: p.lines.map((l) => ({ ...l, amount: null })) });
