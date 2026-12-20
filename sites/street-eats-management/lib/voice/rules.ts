// Voice commands: who may say what, the shapes the confirmation screen edits,
// close-spelling matching and the words used to describe what will change.
// No server-only code here, so the browser can use it too.
import { canManageAccounts, canSell, canTakeOrders, canWorkStock, type Role } from "../auth/roles";
import { formatCost } from "../format";
import { orderMoney, type OrderType } from "../orders/rules";
import type { Payment } from "../sales/rules";

export const ACTIONS = ["order", "purchase", "sale", "expense"] as const;
export type Action = (typeof ACTIONS)[number];
export type Lang = "en" | "ur";

/** The same roles as doing it by hand. The actions behind each command check again. */
export const canVoice = (role: Role, action: Action) =>
  action === "order" ? canTakeOrders(role) : action === "sale" ? canSell(role) : action === "purchase" ? canWorkStock(role) : canManageAccounts(role);

/** Every command the role may give, for the mic button's help text. */
export const voiceActionsFor = (role: Role) => ACTIONS.filter((a) => canVoice(role, a));

export const ACTION_NAMES: Record<Lang, Record<Action, string>> = {
  en: { order: "Create order", purchase: "Record purchase", sale: "Complete sale", expense: "Record expense" },
  ur: { order: "آرڈر بنانا", purchase: "خریداری درج کرنا", sale: "فروخت مکمل کرنا", expense: "خرچ درج کرنا" },
};

// ---------- Limits ----------
/** Longest recording, in seconds. */
export const MAX_SECONDS = 60;
/** The biggest recording the server will take. A minute of speech is far smaller. */
export const MAX_AUDIO_BYTES = 1_500_000;
export const MAX_TRANSCRIPT = 600;
/** Commands one person may start in an hour, and how often one command may be re-read. */
export const COMMANDS_PER_HOUR = 30;
export const ANALYSES_PER_COMMAND = 6;

// ---------- What the confirmation screen edits ----------
export type Suggest = { suggestions: string[] };

export type OrderLine = Suggest & {
  key: string;
  spoken: string;
  productId: string;
  quantity: number;
  instructions: string;
  optionIds: string[];
  /** Add-ons or changes that were said but are not on the menu for this item. */
  unmatchedOptions: string[];
};
export type OrderDraft = {
  action: "order";
  branch: string;
  type: "" | OrderType;
  table: string;
  customerName: string;
  customerPhone: string;
  note: string;
  lines: OrderLine[];
};

export type SaleLine = Suggest & { key: string; spoken: string; productId: string; quantity: number };
export type SaleDraft = { action: "sale"; branch: string; payment: "" | Payment; lines: SaleLine[] };

export type PurchaseLine = Suggest & { key: string; spoken: string; itemId: string; quantity: string; unit: string; amount: string };
export type PurchaseDraft = {
  action: "purchase";
  branch: string;
  supplierId: string;
  supplierSpoken: string;
  supplierSuggestions: string[];
  payment: "cash" | "credit";
  note: string;
  lines: PurchaseLine[];
};

export type ExpenseMethod = "cash" | "bank" | "online" | "later";
export type ExpenseDraft = {
  action: "expense";
  /** Empty means the business as a whole, not one branch. */
  branch: string;
  category: string;
  categorySpoken: string;
  categorySuggestions: string[];
  payee: string;
  note: string;
  amount: string;
  method: "" | ExpenseMethod;
  date: string;
  dueDate: string;
};

export type Draft = OrderDraft | SaleDraft | PurchaseDraft | ExpenseDraft;

export type CatalogOption = { id: string; name: string; price: number };
export type CatalogGroup = { id: string; name: string; multiple: boolean; required: boolean; choices: CatalogOption[] };
export type CatalogProduct = { id: string; name: string; price: number; unavailable: string | null; groups: CatalogGroup[] };
export type CatalogStock = { id: string; name: string; unit: string };
export type Catalog = {
  products: CatalogProduct[];
  stock: CatalogStock[];
  suppliers: { id: string; name: string }[];
  categories: string[];
  tables: string[];
  taxRate: number;
  /** Who may pick credit and which methods: staff only buy for cash. */
  canCredit: boolean;
  canCash: boolean;
};

export type DateUse = {
  /** The date the record will carry. */
  used: string;
  today: string;
  /** The date the person said, if they said one. */
  spoken: string | null;
  spokenWords: string | null;
  /** Only expenses take a spoken date. */
  followsSpoken: boolean;
};

export type Analysis = {
  commandId: string;
  transcript: string;
  language: Lang;
  status: "ready" | "unclear" | "denied";
  action: Action | "unknown";
  /** In plain words, in the language that was spoken. */
  understood: string;
  /** Why it is not ready: not understood, or not allowed. */
  message: string;
  /** A warning about what was said, such as dollars when the app uses rupees. */
  notes: string[];
  date: DateUse;
  branches: { id: string; name: string }[];
  /** This person may also record an expense for the business as a whole, not one branch. */
  general: boolean;
  draft: Draft | null;
  catalog: Catalog | null;
};

// ---------- Dates ----------
export const isoDate = (text: unknown): text is string => typeof text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(text).toISOString().startsWith(text);

/** "Saturday, 19 December 2026" in the language shown. A plain date is read as UTC so it never moves a day. */
export function longDate(date: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK-u-nu-latn" : "en-PK", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date));
}

// ---------- Close spellings ----------
const MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const URDU_FORMS: [RegExp, string][] = [
  [/[يى]/g, "ی"],
  [/ك/g, "ک"],
  [/[ۀہة]/g, "ہ"],
  [/[ۃ]/g, "ہ"],
  [/ھ/g, "ھ"],
  [/[أإآ]/g, "ا"],
];

/** Lower case, no accents or Urdu vowel marks, one space between words. */
export function plain(text: string) {
  let t = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(MARKS, "");
  for (const [from, to] of URDU_FORMS) t = t.replace(from, to);
  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function distance(a: string, b: string) {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

/** 0 to 1: how alike two names are, ignoring case, accents and word order. */
export function likeness(spoken: string, name: string) {
  const a = plain(spoken);
  const b = plain(name);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const whole = 1 - distance(a, b) / Math.max(a.length, b.length);
  const x = a.split(" ").sort();
  const y = b.split(" ").sort();
  const sorted = 1 - distance(x.join(" "), y.join(" ")) / Math.max(a.length, b.length);
  // Each spoken word against its best word in the name.
  const words = x.reduce((sum, w) => sum + Math.max(0, ...y.map((v) => 1 - distance(w, v) / Math.max(w.length, v.length))), 0) / x.length;
  const inside = b.includes(a) || a.includes(b) ? 0.82 : 0;
  return Math.max(whole, sorted, words * 0.9, inside);
}

/** Names that are close to what was said, best first. */
export function closest<T extends { id: string; name: string }>(spoken: string, list: T[], min = 0.55, max = 5) {
  return list
    .map((entry) => ({ entry, score: likeness(spoken, entry.name) }))
    .filter((m) => m.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}

// ---------- Describing what will change ----------
const num = (n: number) => new Intl.NumberFormat("en-PK", { maximumFractionDigits: 3 }).format(n);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const PAYMENT_WORDS: Record<Lang, Record<string, string>> = {
  en: { cash: "cash", card: "card", online: "online payment", credit: "on credit (pay the supplier later)", bank: "bank transfer", later: "a bill to pay later" },
  ur: { cash: "نقد", card: "کارڈ", online: "آن لائن ادائیگی", credit: "ادھار (سپلائر کو بعد میں ادائیگی)", bank: "بینک ٹرانسفر", later: "بعد میں ادا کیا جانے والا بل" },
};
export const TYPE_WORDS: Record<Lang, Record<OrderType, string>> = {
  en: { dine_in: "dine-in", takeout: "takeout", delivery: "delivery" },
  ur: { dine_in: "ڈائن اِن", takeout: "ٹیک آؤٹ", delivery: "ڈیلیوری" },
};

export function orderTotals(draft: OrderDraft, catalog: Catalog) {
  const lines = draft.lines.flatMap((l) => {
    const product = catalog.products.find((p) => p.id === l.productId);
    if (!product) return [];
    const optionsPrice = product.groups.flatMap((g) => g.choices).filter((c) => l.optionIds.includes(c.id)).reduce((s, c) => s + c.price, 0);
    return [{ quantity: l.quantity, unitPrice: product.price, optionsPrice }];
  });
  return orderMoney(lines, catalog.taxRate);
}

export function saleTotal(draft: SaleDraft, catalog: Catalog) {
  const total = draft.lines.reduce((sum, l) => sum + (catalog.products.find((p) => p.id === l.productId)?.price ?? 0) * l.quantity, 0);
  return Math.round(total * 100) / 100;
}

/** The exact changes, one short sentence each, in the language that was spoken. */
export function changes(draft: Draft, catalog: Catalog, lang: Lang, branchName: string): string[] {
  const ur = lang === "ur";
  const name = (list: { id: string; name: string }[], id: string) => list.find((e) => e.id === id)?.name ?? "?";
  if (draft.action === "order") {
    const count = draft.lines.reduce((s, l) => s + l.quantity, 0);
    const { total } = orderTotals(draft, catalog);
    const where = draft.type === "dine_in" ? (draft.table ? (ur ? `، ٹیبل ${draft.table}` : `, table ${draft.table}`) : "") : "";
    return [
      ur
        ? `${num(count)} آئٹمز کا نیا آرڈر بنایا جائے گا${draft.type ? ` (${TYPE_WORDS.ur[draft.type]})` : ""}${where}، کل رقم ${formatCost(total)}۔ یہ باورچی خانے کی اسکرین پر نیا (New) نظر آئے گا اور اسٹاک کم ہوگا۔`
        : `Create an order with ${num(count)} ${plural(count, "item", "items")}${draft.type ? ` (${TYPE_WORDS.en[draft.type]})` : ""}${where}, total ${formatCost(total)}. It will show as New on the Kitchen display and use up stock.`,
      ...draft.lines.filter((l) => l.productId).map((l) => `${l.quantity} × ${name(catalog.products, l.productId)}`),
    ];
  }
  if (draft.action === "sale") {
    const count = draft.lines.reduce((s, l) => s + l.quantity, 0);
    const pay = draft.payment ? PAYMENT_WORDS[lang][draft.payment] : "?";
    return [
      ur
        ? `${num(count)} آئٹمز کی ادا شدہ فروخت درج ہوگی (${pay})، کل رقم ${formatCost(saleTotal(draft, catalog))}۔ اسٹاک کم ہوگا۔`
        : `Record a paid sale of ${num(count)} ${plural(count, "item", "items")} (${pay}), total ${formatCost(saleTotal(draft, catalog))}. Stock will go down.`,
      ...draft.lines.filter((l) => l.productId).map((l) => `${l.quantity} × ${name(catalog.products, l.productId)}`),
    ];
  }
  if (draft.action === "purchase") {
    const total = draft.lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const from = draft.supplierId ? name(catalog.suppliers, draft.supplierId) : "";
    return [
      ur
        ? `${branchName} کے اسٹاک میں اضافہ ہوگا اور ${formatCost(total)} کی خریداری درج ہوگی (${PAYMENT_WORDS.ur[draft.payment]})${from ? `، سپلائر: ${from}` : ""}۔`
        : `Add to ${branchName} stock and record a purchase of ${formatCost(total)} (${PAYMENT_WORDS.en[draft.payment]})${from ? ` from ${from}` : ""}.`,
      ...draft.lines
        .filter((l) => l.itemId)
        .map((l) => (ur ? `${name(catalog.stock, l.itemId)} میں ${l.quantity} ${l.unit} کا اضافہ` : `Increase ${name(catalog.stock, l.itemId)} by ${l.quantity} ${l.unit}`) + ` — ${formatCost(Number(l.amount) || 0)}`),
    ];
  }
  const how = draft.method ? PAYMENT_WORDS[lang][draft.method] : "?";
  return [
    ur
      ? `${draft.category || "?"} کا خرچ ${formatCost(Number(draft.amount) || 0)} درج ہوگا (${how})، تاریخ ${draft.date ? longDate(draft.date, "ur") : "?"}۔`
      : `Add an expense for ${draft.category || "?"} of ${formatCost(Number(draft.amount) || 0)} (${how}), dated ${draft.date ? longDate(draft.date, "en") : "?"}.`,
  ];
}

/** What the confirmation screen says about the date, in the language spoken. */
export function dateNote(date: DateUse, action: Action, lang: Lang) {
  const ur = lang === "ur";
  const used = longDate(date.used, lang);
  if (action === "expense") {
    return ur ? `تاریخ: ${used}${date.spoken ? ` (آپ نے کہا: ${date.spokenWords ?? ""})` : " (آج، کوئی تاریخ نہیں بتائی)"}` : `Date: ${used}${date.spoken ? ` (you said “${date.spokenWords ?? ""}”)` : " (today, no date was said)"}`;
  }
  const todayText = longDate(date.today, lang);
  if (date.spoken && date.spoken !== date.today) {
    return ur
      ? `آپ نے ${longDate(date.spoken, "ur")} کہا۔ یہ ریکارڈ آج، ${todayText} کے لیے محفوظ ہوگا، جیسے ہاتھ سے کرنے پر ہوتا ہے۔ تصدیق کریں تو آج کی تاریخ پر محفوظ ہوگا، ورنہ منسوخ کریں۔`
      : `You said ${longDate(date.spoken, "en")}. This is recorded for today, ${todayText}, the same as when done by hand. Confirm to record it for today, or cancel.`;
  }
  return ur ? `تاریخ: ${todayText} (آج)` : `Date: ${todayText} (today)`;
}
