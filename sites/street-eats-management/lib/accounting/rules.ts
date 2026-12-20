// Words and sums shared by the accounting pages and server actions.
import type { Movements } from "./store";

export const METHODS = ["cash", "bank", "online"] as const;
export type Method = (typeof METHODS)[number];

export const METHOD_NAMES: Record<Method, string> = { cash: "Cash from the drawer", bank: "Bank transfer", online: "Online" };

export const isMethod = (value: string): value is Method => (METHODS as readonly string[]).includes(value);

/** Expenses in this category must say who was paid. */
export const WAGES = "Wages";

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/** 2026-12-20, and a day that exists. */
export const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);
export const isMonth = (text: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(text);

/** Today's date where the restaurant is. */
export const todayIn = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

/** The month `back` months before this one, both as 2026-12. */
export function monthBefore(month: string, back: number) {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 - back, 1)).toISOString().slice(0, 7);
}

/** What the drawer gained or lost since it was last counted. */
export const movementTotal = (m: Movements) => roundMoney(m.sales + m.suppliers + m.expenses + m.cashIn + m.cashOut + m.corrections);

type Figures = { sales: number; cost: number; waste: number; counts: number; expenses: number };
export const netProfit = (m: Figures) => roundMoney(m.sales - m.cost - m.waste - m.counts - m.expenses);
