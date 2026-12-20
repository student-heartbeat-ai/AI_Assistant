// All money, numbers and dates go through here, so the region in
// restaurant.ts is applied everywhere.
import { restaurant } from "./restaurant";

const { locale, currency } = restaurant.region;

const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const change = new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "always" });

const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
const price = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const stamp = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: restaurant.region.timeZone });

export const formatQuantity = (value: number) => quantity.format(value);
export const formatCost = (value: number) => `${currency.symbol} ${price.format(value)}`;
/** A moment, in the restaurant's own time zone. */
export const formatDateTime = (at: Date) => stamp.format(at);
export const formatNumber = (value: number) => whole.format(value);
export const formatMoney = (value: number) => `${currency.symbol} ${whole.format(value)}`;
export const formatMoneyShort = (value: number) => `${currency.symbol} ${compact.format(value)}`;
export const formatPercent = (fraction: number) => percent.format(fraction);
export const formatChange = (fraction: number) => change.format(fraction);

// A plain date such as 2026-10-01 is read and written as UTC so it never shifts a day.
const day = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
export const formatDay = (date: string) => day.format(new Date(date));

/** "Zia Khan" becomes "ZK". */
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter((_, i, words) => i === 0 || i === words.length - 1)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? "")
    .join("");
