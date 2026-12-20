"use server";

// Voice commands. Reading the words never changes anything. Only Confirm does,
// and it goes through the same actions the screens use, so every role check,
// validation and total is the same as doing it by hand.

import { backOfficeUser } from "../auth/actor";
import { ALL_BRANCHES } from "../auth/roles";
import { branchAccess } from "../branches/store";
import { addExpense } from "../accounting/actions";
import { isDate, todayIn } from "../accounting/rules";
import { sendOrder } from "../orders/actions";
import { orderMoney, isOrderType } from "../orders/rules";
import { orderStore, type Shortage } from "../orders/store";
import { savePurchase } from "../purchasing/actions";
import { restaurant } from "../restaurant";
import { completeSale } from "../sales/actions";
import { convert, round3 } from "../sales/rules";
import { salesStore } from "../sales/store";
import { stockStore } from "../stock/store";
import { understand } from "./analyze";
import { ACTIONS as ACTION_LIST, ACTION_NAMES, ANALYSES_PER_COMMAND, canVoice, MAX_TRANSCRIPT, type Action, type Analysis, type Draft, type Lang } from "./rules";
import { voiceStore } from "./store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timeZone = restaurant.region.timeZone;

const SAY = {
  en: {
    unclear: "I could not tell what you want to do. Check the words below, then try again or pick an action.",
    denied: (action: string) => `Your role is not allowed to do this: ${action.toLowerCase()}. Nothing was changed.`,
    nobranch: "There is no open branch for this account.",
    busy: "The voice service is not answering right now. Please try again in a moment.",
    limit: "This command has been read too many times. Please start again.",
    gone: "That voice command is no longer open. Please start again.",
  },
  ur: {
    unclear: "مجھے سمجھ نہیں آیا کہ آپ کیا کرنا چاہتے ہیں۔ نیچے الفاظ دیکھیں، پھر دوبارہ کوشش کریں یا کوئی عمل منتخب کریں۔",
    denied: (action: string) => `آپ کے کردار کو "${action}" کی اجازت نہیں ہے۔ کچھ تبدیل نہیں ہوا۔`,
    nobranch: "اس اکاؤنٹ کے لیے کوئی کھلی برانچ نہیں ہے۔",
    busy: "آواز کی سروس اس وقت جواب نہیں دے رہی۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",
    limit: "اس کمانڈ کو بہت بار پڑھا جا چکا ہے۔ براہ کرم دوبارہ شروع کریں۔",
    gone: "یہ آواز کی کمانڈ اب کھلی نہیں ہے۔ براہ کرم دوبارہ شروع کریں۔",
  },
} as const;

async function actor() {
  const user = await backOfficeUser();
  if (!user) return null;
  const access = await branchAccess(user.branch);
  return { user, open: access.open, ids: access.ids };
}

export type AnalyzeResult = { status: "ok"; analysis: Analysis } | { status: "error"; message: string };

/** Reads the words (again, if they were corrected) for one branch. Changes nothing but the voice log. */
export async function analyzeVoice(input: { commandId: string; transcript: string; branch: string; action?: Action }): Promise<AnalyzeResult> {
  const fail = (message: string): AnalyzeResult => ({ status: "error", message });
  try {
    const me = await actor();
    if (!me || !UUID.test(String(input?.commandId))) return fail(SAY.en.gone);
    const command = await voiceStore.get(input.commandId, me.user.id);
    if (!command || !["analyzed", "denied", "failed"].includes(command.status)) return fail(SAY.en.gone);
    if (command.analyses >= ANALYSES_PER_COMMAND) return fail(SAY.en.limit);
    const transcript = String(input.transcript ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_TRANSCRIPT);
    if (!transcript) return fail(SAY.en.unclear);
    const branch = me.ids.includes(input.branch) ? input.branch : me.ids.includes(me.user.branch) ? me.user.branch : me.ids[0];
    if (!branch) return fail(SAY.en.nobranch);

    const today = todayIn(timeZone);
    let read;
    try {
      read = await understand(transcript, { role: me.user.role, branch, branches: me.ids, today }, (ACTION_LIST as readonly string[]).includes(String(input.action)) ? input.action : undefined);
    } catch (err) {
      console.error("[Voice]", err instanceof Error ? err.message : err);
      return fail(SAY.en.busy);
    }
    const { language, action, draft, catalog } = read;
    const say = SAY[language];
    const base = {
      commandId: command.id,
      transcript,
      language,
      understood: read.understood,
      notes: read.notes,
      branches: me.open.map((b) => ({ id: b.id, name: b.name })),
      general: me.user.branch === ALL_BRANCHES,
      date: {
        used: draft?.action === "expense" ? draft.date : today,
        today,
        spoken: read.spoken,
        spokenWords: read.spokenWords,
        followsSpoken: draft?.action === "expense",
      },
    };

    if (action === "unknown") {
      await voiceStore.analyzed(command.id, me.user.id, { transcript, language, action: "unknown", branch, understood: { understood: read.understood, raw: read.raw }, status: "analyzed" });
      return { status: "ok", analysis: { ...base, status: "unclear", action: "unknown", message: say.unclear, draft: null, catalog: null } };
    }
    if (!canVoice(me.user.role, action)) {
      await voiceStore.analyzed(command.id, me.user.id, { transcript, language, action, branch, understood: { understood: read.understood, raw: read.raw }, status: "denied" });
      return { status: "ok", analysis: { ...base, status: "denied", action, message: say.denied(ACTION_NAMES[language][action]), notes: [], draft: null, catalog: null } };
    }
    await voiceStore.analyzed(command.id, me.user.id, { transcript, language, action, branch, understood: { understood: read.understood, draft, raw: read.raw }, status: "analyzed" });
    return { status: "ok", analysis: { ...base, status: "ready", action, message: "", draft, catalog } };
  } catch (err) {
    console.error("[Voice]", err instanceof Error ? err.message : err);
    return fail(SAY.en.busy);
  }
}

export type ConfirmResult =
  | { status: "done"; kind: Action; id: string; message: string; href: string; link: string }
  | { status: "short"; shortages: Shortage[] }
  | { status: "error"; message: string };

const FAIL = (message: string): ConfirmResult => ({ status: "error", message });
const LINKS: Record<Lang, Record<Action, string>> = {
  en: { order: "Open the order", purchase: "Open Purchasing", sale: "Open Sales", expense: "Open the expense" },
  ur: { order: "آرڈر کھولیں", purchase: "خریداری کھولیں", sale: "فروخت کھولیں", expense: "خرچ کھولیں" },
};

const money = (n: unknown) => (typeof n === "string" && /^\d{1,8}(\.\d{1,2})?$/.test(n.trim()) ? Number(n.trim()) : null);
const word = (text: unknown, max: number) => (typeof text === "string" ? text.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Applies the corrected draft, only when the person confirms. Everything is checked again here. */
export async function confirmVoice(input: { commandId: string; draft: Draft; confirmShort?: boolean }): Promise<ConfirmResult> {
  try {
    const me = await actor();
    if (!me || !UUID.test(String(input?.commandId)) || !input.draft) return FAIL(SAY.en.gone);
    const command = await voiceStore.get(input.commandId, me.user.id);
    if (!command) return FAIL(SAY.en.gone);
    const language: Lang = command.language === "ur" ? "ur" : "en";
    const draft = input.draft;
    const action = draft.action;
    // Pressing Confirm twice, or a reply that was lost, shows the same result again.
    if (command.status === "confirmed" && command.resultKind && command.resultId) return done(command.resultKind as Action, command.resultId, draft, language, command.branch ?? "", command.resultKind === "order" ? "" : command.resultId);
    if (!["analyzed", "failed"].includes(command.status) || command.action !== action) return FAIL(SAY[language].gone);
    if (!canVoice(me.user.role, action)) {
      await voiceStore.finish(command.id, me.user.id, "denied", { error: "role" });
      return FAIL(SAY[language].denied(ACTION_NAMES[language][action]));
    }
    const branch = word(draft.branch, 60);
    const token = command.id;

    let result: ConfirmResult;
    if (action === "order") result = await applyOrder(draft, branch, token, input.confirmShort === true, language);
    else if (action === "sale") result = await applySale(draft, branch, token, input.confirmShort === true, language);
    else if (action === "purchase") result = await applyPurchase(draft, branch, token, me.user.id, language);
    else result = await applyExpense(draft, branch, token, me.user.id, language, me.user.branch === ALL_BRANCHES);

    if (result.status === "done") {
      await voiceStore.finish(command.id, me.user.id, "confirmed", { confirmed: draft, resultKind: result.kind, resultId: result.id });
    } else if (result.status === "error") {
      await voiceStore.finish(command.id, me.user.id, "failed", { confirmed: draft, error: result.message.slice(0, 300) });
    }
    return result;
  } catch (err) {
    console.error("[Voice]", err instanceof Error ? err.message : err);
    return FAIL("Nothing was saved. Please try again.");
  }
}

/** `label` is the number people know it by (an order's ticket); it is left out when the command is shown again. */
function done(kind: Action, id: string, draft: Draft, language: Lang, branch: string, label = id): ConfirmResult {
  const date = draft.action === "expense" ? draft.date : "";
  const href =
    kind === "order"
      ? `/orders?branch=${encodeURIComponent(branch)}`
      : kind === "sale"
        ? "/sales"
        : kind === "purchase"
          ? "/purchasing"
          : `/accounting?tab=expenses&month=${(date || todayIn(timeZone)).slice(0, 7)}`;
  const ur = language === "ur";
  const message =
    kind === "order" ? (ur ? `آرڈر${label ? ` نمبر ${label}` : ""} بن گیا۔ یہ باورچی خانے کی اسکرین پر نیا نظر آئے گا۔` : `Order${label ? ` #${label}` : ""} was created. It is New on the Kitchen display.`)
    : kind === "sale" ? (ur ? `فروخت${label ? ` نمبر ${label}` : ""} درج ہو گئی۔` : `Sale${label ? ` #${label}` : ""} was recorded.`)
    : kind === "purchase" ? (ur ? `خریداری${label ? ` نمبر ${label}` : ""} درج ہو گئی اور اسٹاک میں شامل ہو گئی۔` : `Purchase${label ? ` #${label}` : ""} was saved and added to stock.`)
    : ur ? "خرچ درج ہو گیا۔" : "The expense was saved.";
  return { status: "done", kind, id, message, href, link: LINKS[language][kind] };
}

async function applyOrder(draft: Draft, branch: string, token: string, confirmShort: boolean, language: Lang): Promise<ConfirmResult> {
  if (draft.action !== "order") return FAIL("Check the order and try again.");
  const me = await actor();
  if (!me || !me.ids.includes(branch)) return FAIL("You are not allowed to do that.");
  if (!isOrderType(draft.type)) return FAIL(language === "ur" ? "آرڈر کی قسم منتخب کریں۔" : "Choose dine-in, takeout or delivery.");
  const menu = await orderStore().menu(branch, me.ids);
  const lines = [];
  for (const l of draft.lines ?? []) {
    const product = menu.find((m) => m.id === l.productId);
    if (!product) return FAIL(language === "ur" ? "ہر لائن کے لیے مینو سے آئٹم منتخب کریں۔" : "Choose a menu item for every line.");
    if (product.unavailable) return FAIL(`${product.name}: ${product.unavailable}`);
    if (!Number.isInteger(l.quantity) || l.quantity < 1) return FAIL(language === "ur" ? "ہر آئٹم کی مقدار درج کریں۔" : "Enter a quantity for every item.");
    const choices = product.groups.flatMap((g) => g.choices);
    const optionIds = [...new Set(Array.isArray(l.optionIds) ? l.optionIds : [])];
    if (!optionIds.every((id) => choices.some((c) => c.id === id))) return FAIL("An option does not belong to that item. Check the options.");
    for (const g of product.groups) {
      const picked = g.choices.filter((c) => optionIds.includes(c.id)).length;
      if ((g.required && !picked) || (!g.multiple && picked > 1)) return FAIL(`${product.name}: ${language === "ur" ? "ضروری آپشن منتخب کریں" : "choose"} ${g.name}`);
    }
    lines.push({
      productId: product.id,
      quantity: l.quantity,
      instructions: word(l.instructions, 200),
      optionIds,
      unitPrice: product.price,
      optionsPrice: choices.filter((c) => optionIds.includes(c.id)).reduce((s, c) => s + c.price, 0),
    });
  }
  if (!lines.length) return FAIL(language === "ur" ? "کم از کم ایک آئٹم شامل کریں۔" : "Add at least one item.");
  const { total } = orderMoney(lines, restaurant.region.salesTaxRate);
  const result = await sendOrder({
    branch,
    token,
    type: draft.type,
    tableName: word(draft.table, 20),
    customerName: word(draft.customerName, 60),
    customerPhone: word(draft.customerPhone, 20),
    note: word(draft.note, 300),
    lines: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, instructions: l.instructions, optionIds: l.optionIds })),
    expectedTotal: total,
    confirmShort,
  });
  if (result.status === "short") return result;
  if (result.status === "error") return FAIL(result.message);
  return done("order", result.id, draft, language, branch, String(result.ticket));
}

async function applySale(draft: Draft, branch: string, token: string, confirmShort: boolean, language: Lang): Promise<ConfirmResult> {
  if (draft.action !== "sale") return FAIL("Check the sale and try again.");
  const me = await actor();
  if (!me || !me.ids.includes(branch)) return FAIL("You are not allowed to do that.");
  if (!["cash", "card", "online"].includes(draft.payment)) return FAIL(language === "ur" ? "ادائیگی کا طریقہ منتخب کریں۔" : "Choose how it was paid.");
  const products = (await salesStore().listProducts([branch], {})).filter((p) => p.active);
  const merged = new Map<string, number>();
  for (const l of draft.lines ?? []) {
    if (!products.some((p) => p.id === l.productId)) return FAIL(language === "ur" ? "ہر لائن کے لیے آئٹم منتخب کریں۔" : "Choose an item for every line.");
    if (!Number.isInteger(l.quantity) || l.quantity < 1) return FAIL(language === "ur" ? "ہر آئٹم کی مقدار درج کریں۔" : "Enter a quantity for every item.");
    merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.quantity);
  }
  if (!merged.size) return FAIL(language === "ur" ? "کم از کم ایک آئٹم شامل کریں۔" : "Add at least one item.");
  const lines = [...merged].map(([productId, quantity]) => ({ productId, quantity }));
  const expectedTotal = Math.round(lines.reduce((s, l) => s + (products.find((p) => p.id === l.productId)?.price ?? 0) * l.quantity, 0) * 100) / 100;
  const result = await completeSale({ branch, payment: draft.payment as "cash" | "card" | "online", token, lines, expectedTotal, confirmShort });
  if (result.status === "short") return result;
  if (result.status === "error") return FAIL(result.message);
  return done("sale", result.id, draft, language, branch);
}

async function applyPurchase(draft: Draft, branch: string, token: string, userId: string, language: Lang): Promise<ConfirmResult> {
  if (draft.action !== "purchase") return FAIL("Check the purchase and try again.");
  const me = await actor();
  if (!me || !me.ids.includes(branch)) return FAIL("You are not allowed to do that.");
  const items = await stockStore().listItems([branch], { costs: false });
  const lines = [];
  for (const l of draft.lines ?? []) {
    const item = items.find((i) => i.id === l.itemId && i.active);
    if (!item) return FAIL(language === "ur" ? "ہر لائن کے لیے اسٹاک آئٹم منتخب کریں۔" : "Choose a stock item for every line.");
    const said = Number(l.quantity);
    const quantity = convert(said, l.unit || item.unit, item.unit);
    if (!Number.isFinite(said) || said <= 0 || quantity === null) return FAIL(`${item.name}: ${language === "ur" ? `مقدار اور اکائی چیک کریں (اسٹاک ${item.unit} میں ہے)` : `check the quantity and unit (stock is counted in ${item.unit})`}`);
    const amount = money(l.amount);
    if (!amount) return FAIL(`${item.name}: ${language === "ur" ? "ادا کی گئی قیمت درج کریں" : "enter the price paid"}`);
    lines.push({ itemId: item.id, quantity: round3(quantity), amount });
  }
  if (!lines.length) return FAIL(language === "ur" ? "کم از کم ایک آئٹم شامل کریں۔" : "Add at least one item.");
  if (draft.payment !== "cash" && draft.payment !== "credit") return FAIL("Choose cash or credit.");
  const result = await savePurchase({ kind: "buy", branch, supplierId: word(draft.supplierId, 40), payment: draft.payment, note: word(draft.note, 120), token, lines });
  if (!result.ok) return FAIL(result.error ?? "The purchase was not saved.");
  const id = (await voiceStore.createdPurchase(token, userId)) ?? "";
  return done("purchase", id, draft, language, branch);
}

async function applyExpense(draft: Draft, branch: string, token: string, userId: string, language: Lang, allBranches: boolean): Promise<ConfirmResult> {
  if (draft.action !== "expense") return FAIL("Check the expense and try again.");
  const me = await actor();
  if (!me || (branch ? !me.ids.includes(branch) : !allBranches)) return FAIL("You are not allowed to do that.");
  if (!draft.method) return FAIL(language === "ur" ? "ادائیگی کا طریقہ منتخب کریں۔" : "Choose how it was paid.");
  if (!isDate(draft.date)) return FAIL(language === "ur" ? "تاریخ درست کریں۔" : "Enter the date.");
  const form = new FormData();
  form.set("branch", branch);
  form.set("category", word(draft.category, 40));
  form.set("payee", word(draft.payee, 80));
  form.set("note", word(draft.note, 120));
  form.set("amount", word(draft.amount, 20));
  form.set("date", draft.date);
  form.set("method", draft.method);
  form.set("dueDate", draft.method === "later" ? word(draft.dueDate, 10) : "");
  form.set("token", token);
  const result = await addExpense({}, form);
  if (!result.ok) return FAIL(result.error ?? "The expense was not saved.");
  const id = (await voiceStore.createdExpense(token, userId)) ?? "";
  return done("expense", id, draft, language, branch);
}

/** Closing the confirmation screen without saving. The words stay in the log, marked Cancelled. */
export async function cancelVoice(commandId: string) {
  try {
    const me = await actor();
    if (!me || !UUID.test(String(commandId))) return;
    await voiceStore.finish(commandId, me.user.id, "cancelled");
  } catch (err) {
    console.error("[Voice]", err instanceof Error ? err.message : err);
  }
}
