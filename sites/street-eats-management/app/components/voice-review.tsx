"use client";

// The confirmation screen's editable part: what was understood, what will change,
// and a field for every detail, so anything can be corrected before saving.
import { formatCost } from "@/lib/format";
import { WAGES } from "@/lib/accounting/rules";
import { recipeUnits } from "@/lib/sales/rules";
import { ORDER_TYPES } from "@/lib/orders/rules";
import {
  changes,
  dateNote,
  orderTotals,
  PAYMENT_WORDS,
  TYPE_WORDS,
  type Analysis,
  type Catalog,
  type Draft,
  type ExpenseDraft,
  type Lang,
  type OrderDraft,
  type PurchaseDraft,
  type SaleDraft,
} from "@/lib/voice/rules";
import { input } from "./forms";

const field = `${input} !py-2`;
const key = () => Math.random().toString(36).slice(2, 10);
const label = "mb-1 block text-sm font-bold";
const bad = "border-danger ring-1 ring-danger";

/** What is still missing or wrong, in the language that was spoken. Empty means it can be confirmed. */
export function problems(draft: Draft, catalog: Catalog, today: string, lang: Lang): string[] {
  const ur = lang === "ur";
  const t = (en: string, u: string) => (ur ? u : en);
  const out: string[] = [];
  if (draft.action === "order") {
    if (!draft.type) out.push(t("Choose dine-in, takeout or delivery.", "ڈائن اِن، ٹیک آؤٹ یا ڈیلیوری منتخب کریں۔"));
    if (draft.type === "dine_in" && !draft.table.trim()) out.push(t("Choose the table.", "ٹیبل منتخب کریں۔"));
    if (draft.type && draft.type !== "dine_in" && !draft.customerName.trim()) out.push(t("Enter the customer's name.", "گاہک کا نام درج کریں۔"));
    if (draft.type === "delivery" && !/^[0-9+\-\s()]{7,20}$/.test(draft.customerPhone)) out.push(t("Enter the customer's phone number.", "گاہک کا فون نمبر درج کریں۔"));
    if (!draft.lines.length) out.push(t("Add at least one item.", "کم از کم ایک آئٹم شامل کریں۔"));
    for (const l of draft.lines) {
      const p = catalog.products.find((x) => x.id === l.productId);
      if (!p) out.push(t(`Choose a menu item for “${l.spoken || "?"}”.`, `“${l.spoken || "?"}” کے لیے مینو سے آئٹم منتخب کریں۔`));
      else {
        if (p.unavailable) out.push(`${p.name}: ${p.unavailable}`);
        for (const g of p.groups) if (g.required && !g.choices.some((c) => l.optionIds.includes(c.id))) out.push(t(`${p.name}: choose ${g.name}.`, `${p.name}: ${g.name} منتخب کریں۔`));
      }
      if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 99) out.push(t(`Enter the quantity for ${p?.name ?? l.spoken ?? "the item"}.`, `${p?.name ?? l.spoken ?? "آئٹم"} کی مقدار درج کریں۔`));
    }
  } else if (draft.action === "sale") {
    if (!draft.payment) out.push(t("Choose how it was paid.", "ادائیگی کا طریقہ منتخب کریں۔"));
    if (!draft.lines.length) out.push(t("Add at least one item.", "کم از کم ایک آئٹم شامل کریں۔"));
    for (const l of draft.lines) {
      const p = catalog.products.find((x) => x.id === l.productId);
      if (!p) out.push(t(`Choose an item for “${l.spoken || "?"}”.`, `“${l.spoken || "?"}” کے لیے آئٹم منتخب کریں۔`));
      if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 999) out.push(t(`Enter the quantity for ${p?.name ?? l.spoken ?? "the item"}.`, `${p?.name ?? l.spoken ?? "آئٹم"} کی مقدار درج کریں۔`));
    }
    const ids = draft.lines.map((l) => l.productId).filter(Boolean);
    if (new Set(ids).size !== ids.length) out.push(t("An item is listed twice. Combine the lines.", "ایک آئٹم دو بار آیا ہے۔ لائنیں ملا دیں۔"));
  } else if (draft.action === "purchase") {
    if (!draft.lines.length) out.push(t("Add at least one item.", "کم از کم ایک آئٹم شامل کریں۔"));
    for (const l of draft.lines) {
      const item = catalog.stock.find((x) => x.id === l.itemId);
      if (!item) out.push(t(`Choose a stock item for “${l.spoken || "?"}”.`, `“${l.spoken || "?"}” کے لیے اسٹاک آئٹم منتخب کریں۔`));
      const name = item?.name ?? l.spoken ?? "";
      if (!(Number(l.quantity) > 0)) out.push(t(`Enter how much ${name} was bought.`, `${name} کتنا خریدا، درج کریں۔`));
      if (!(Number(l.amount) > 0)) out.push(t(`Enter the price paid for ${name}.`, `${name} کی ادا کی گئی قیمت درج کریں۔`));
    }
    const ids = draft.lines.map((l) => l.itemId).filter(Boolean);
    if (new Set(ids).size !== ids.length) out.push(t("An item is listed twice. Combine the lines.", "ایک آئٹم دو بار آیا ہے۔ لائنیں ملا دیں۔"));
  } else {
    if (!draft.category) out.push(t("Choose what the expense was for.", "خرچ کس مد میں تھا، منتخب کریں۔"));
    if (!(Number(draft.amount) > 0)) out.push(t("Enter the amount.", "رقم درج کریں۔"));
    if (!draft.date || draft.date > today) out.push(t("Enter the date, today or earlier.", "تاریخ درج کریں، آج یا اس سے پہلے کی۔"));
    if (!draft.method) out.push(t("Choose how it was paid.", "ادائیگی کا طریقہ منتخب کریں۔"));
    if (draft.category === WAGES && !draft.payee.trim()) out.push(t("Enter who was paid.", "بتائیں کسے ادائیگی کی گئی۔"));
    if (draft.method === "cash" && !draft.branch) out.push(t("Cash comes out of a branch's drawer, so choose the branch.", "نقد برانچ کی دراز سے نکلتا ہے، اس لیے برانچ منتخب کریں۔"));
  }
  return out;
}

function Pick({ value, onChange, list, suggestions, invalid, placeholder = "Choose…", name }: { value: string; onChange: (id: string) => void; list: { id: string; name: string }[]; suggestions: string[]; invalid?: boolean; placeholder?: string; name: string }) {
  const near = list.filter((e) => suggestions.includes(e.id));
  return (
    <select aria-label={name} value={value} onChange={(e) => onChange(e.target.value)} className={`${field} ${invalid && !value ? bad : ""}`}>
      <option value="">{placeholder}</option>
      {near.length > 0 && (
        <optgroup label="Did you mean">
          {near.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label={near.length ? "Everything else" : "All"}>
        {list
          .filter((e) => !suggestions.includes(e.id))
          .map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
      </optgroup>
    </select>
  );
}

/** What the speaker said about a line and how it was matched, in words. */
function Heard({ spoken, matched, choices, lang }: { spoken: string; matched: boolean; choices: number; lang: Lang }) {
  if (!spoken) return null;
  const ur = lang === "ur";
  const text = matched
    ? ur
      ? `آپ نے کہا: “${spoken}”`
      : `You said “${spoken}”`
    : choices > 1
      ? ur
        ? `“${spoken}” ایک سے زیادہ سے ملتا ہے۔ ایک منتخب کریں۔`
        : `“${spoken}” could be more than one. Choose the right one.`
      : choices === 1
        ? ur
          ? `“${spoken}” کے قریب ایک نام ملا۔ تصدیق کے لیے منتخب کریں۔`
          : `“${spoken}” is close to one name. Choose it to confirm.`
        : ur
          ? `“${spoken}” فہرست میں نہیں ملا۔ فہرست سے منتخب کریں۔ نیا آئٹم خودبخود نہیں بنایا جائے گا۔`
          : `“${spoken}” was not found. Choose from the list. Nothing new is created for you.`;
  return (
    <p dir={ur ? "rtl" : "ltr"} lang={lang} className={`text-xs ${ur ? "font-urdu" : ""} ${matched ? "text-muted" : "font-bold text-danger"}`}>
      {text}
    </p>
  );
}

const chip = (on: boolean) => `cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-bold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`;

function Segment<T extends string>({ value, onChange, options, invalid, name }: { value: T | ""; onChange: (v: T) => void; options: { id: T; name: string }[]; invalid?: boolean; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className={`flex flex-wrap gap-2 rounded-xl ${invalid && !value ? "p-1 " + bad : ""}`}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={chip(value === o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

export default function VoiceReview({ analysis, draft, setDraft, lang }: { analysis: Analysis; draft: Draft; setDraft: (d: Draft) => void; lang: Lang }) {
  const catalog = analysis.catalog!;
  const ur = lang === "ur";
  const branchName = analysis.branches.find((b) => b.id === draft.branch)?.name ?? "";
  const list = changes(draft, catalog, lang, branchName);
  const todo = problems(draft, catalog, analysis.date.today, lang);
  const urdu = ur ? "font-urdu" : "";

  return (
    <div className="space-y-5">
      {/* 1. What was understood, in the language that was spoken */}
      <section aria-label={ur ? "میں نے کیا سمجھا" : "What I understood"} dir={ur ? "rtl" : "ltr"} lang={lang} className={`rounded-xl bg-good-soft px-4 py-3 ${urdu}`}>
        <p className="text-xs font-bold tracking-wide text-good uppercase">{ur ? "میں نے یہ سمجھا" : "What I understood"}</p>
        <p className="mt-1 font-bold">{analysis.understood}</p>
      </section>

      {analysis.notes.map((n) => (
        <p key={n} dir={ur ? "rtl" : "ltr"} lang={lang} role="status" className={`rounded-lg border border-accent bg-accent/15 px-3 py-2 text-sm font-bold ${urdu}`}>
          {n}
        </p>
      ))}

      {/* 2. The date that will be used */}
      <p dir={ur ? "rtl" : "ltr"} lang={lang} className={`flex items-start gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-bold ${urdu}`}>
        <span aria-hidden="true">📅</span>
        <span>{dateNote({ ...analysis.date, used: draft.action === "expense" ? draft.date || analysis.date.today : analysis.date.today }, draft.action, lang)}</span>
      </p>

      {/* 3. Editable fields */}
      {draft.action === "order" && <OrderEditor draft={draft} set={setDraft} catalog={catalog} lang={lang} />}
      {draft.action === "sale" && <SaleEditor draft={draft} set={setDraft} catalog={catalog} lang={lang} />}
      {draft.action === "purchase" && <PurchaseEditor draft={draft} set={setDraft} catalog={catalog} lang={lang} />}
      {draft.action === "expense" && <ExpenseEditor draft={draft} set={setDraft} catalog={catalog} analysis={analysis} lang={lang} />}

      {analysis.branches.length > 1 && draft.action !== "expense" && (
        <p className="text-xs text-muted">
          {ur ? "برانچ" : "Branch"}: <b>{branchName}</b>
        </p>
      )}

      {/* 4. The exact changes, worked out again from the fields above */}
      <section aria-label={ur ? "کیا تبدیل ہوگا" : "What will change"} dir={ur ? "rtl" : "ltr"} lang={lang} className={`rounded-xl border-2 border-brand px-4 py-3 ${urdu}`}>
        <p className="text-xs font-bold tracking-wide text-brand uppercase">{ur ? "یہ تبدیلیاں ہوں گی" : "What will change"}</p>
        <p className="mt-1 font-bold">{list[0]}</p>
        {list.length > 1 && (
          <ul className="mt-1 list-disc ps-5 text-sm">
            {list.slice(1).map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">{ur ? "تصدیق سے پہلے کچھ بھی محفوظ نہیں ہوتا۔" : "Nothing is saved until you press Confirm."}</p>
      </section>

      {todo.length > 0 && (
        <div dir={ur ? "rtl" : "ltr"} lang={lang} role="status" className={`rounded-lg border border-danger bg-white px-3 py-2 text-sm ${urdu}`}>
          <p className="font-bold text-danger">{ur ? "آگے بڑھنے سے پہلے یہ مکمل کریں:" : "Before you can confirm:"}</p>
          <ul className="list-disc ps-5">
            {todo.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type Edit<D> = { draft: D; set: (d: Draft) => void; catalog: Catalog; lang: Lang };

function OrderEditor({ draft, set, catalog, lang }: Edit<OrderDraft>) {
  const ur = lang === "ur";
  const patch = (p: Partial<OrderDraft>) => set({ ...draft, ...p });
  const line = (i: number, p: Partial<OrderDraft["lines"][number]>) => patch({ lines: draft.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const totals = orderTotals(draft, catalog);
  return (
    <div className="space-y-4">
      <div>
        <span className={label}>Order type</span>
        <Segment name="Order type" value={draft.type} invalid onChange={(v) => patch({ type: v })} options={ORDER_TYPES.map((t) => ({ id: t, name: TYPE_WORDS.en[t] }))} />
      </div>
      {draft.type === "dine_in" && (
        <label className="block">
          <span className={label}>Table</span>
          {catalog.tables.length ? (
            <select value={draft.table} onChange={(e) => patch({ table: e.target.value })} className={`${field} ${!draft.table ? bad : ""}`}>
              <option value="">Choose the table…</option>
              {catalog.tables.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          ) : (
            <input value={draft.table} maxLength={20} onChange={(e) => patch({ table: e.target.value })} className={`${field} ${!draft.table ? bad : ""}`} />
          )}
        </label>
      )}
      {(draft.type === "takeout" || draft.type === "delivery") && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Customer name</span>
            <input value={draft.customerName} maxLength={60} onChange={(e) => patch({ customerName: e.target.value })} className={`${field} ${!draft.customerName.trim() ? bad : ""}`} />
          </label>
          {draft.type === "delivery" && (
            <label className="block">
              <span className={label}>Phone</span>
              <input value={draft.customerPhone} maxLength={20} inputMode="tel" onChange={(e) => patch({ customerPhone: e.target.value })} className={`${field} ${!/^[0-9+\-\s()]{7,20}$/.test(draft.customerPhone) ? bad : ""}`} />
            </label>
          )}
        </div>
      )}

      <ul className="space-y-3">
        {draft.lines.map((l, i) => {
          const product = catalog.products.find((p) => p.id === l.productId);
          return (
            <li key={l.key} className="space-y-2 rounded-xl border border-line bg-white p-3">
              <div className="grid grid-cols-[1fr_5.5rem_auto] items-start gap-2">
                <div>
                  <Pick name="Item" value={l.productId} suggestions={l.suggestions} invalid list={catalog.products.map((p) => ({ id: p.id, name: p.unavailable ? `${p.name} (unavailable)` : p.name }))} onChange={(id) => line(i, { productId: id, optionIds: [], suggestions: [] })} />
                  <Heard spoken={l.spoken} matched={!!l.productId} choices={l.suggestions.length} lang={lang} />
                </div>
                <input aria-label="Quantity" type="number" min={1} max={99} step={1} inputMode="numeric" value={l.quantity || ""} placeholder="Qty" onChange={(e) => line(i, { quantity: e.target.value === "" ? 0 : Math.floor(Number(e.target.value)) })} className={`${field} ${!(l.quantity >= 1) ? bad : ""}`} />
                <button type="button" aria-label="Remove this item" onClick={() => patch({ lines: draft.lines.filter((_, j) => j !== i) })} className="cursor-pointer rounded-lg border border-line px-3 py-2 font-bold">
                  ✕
                </button>
              </div>
              {product?.groups.map((g) => (
                <fieldset key={g.id}>
                  <legend className="mb-1 text-xs font-bold text-muted">
                    {g.name} {g.required ? "(required)" : ""}
                  </legend>
                  <div className={`flex flex-wrap gap-1.5 rounded-xl ${g.required && !g.choices.some((c) => l.optionIds.includes(c.id)) ? "p-1 " + bad : ""}`}>
                    {g.choices.map((c) => {
                      const on = l.optionIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            const mine = g.choices.map((x) => x.id);
                            const rest = l.optionIds.filter((id) => !mine.includes(id));
                            const kept = g.multiple ? l.optionIds.filter((id) => id !== c.id) : rest;
                            line(i, { optionIds: on && (g.multiple || !g.required) ? kept : [...(g.multiple ? l.optionIds : rest), c.id] });
                          }}
                          className={chip(on)}
                        >
                          {c.name}
                          {c.price ? ` +${formatCost(c.price)}` : ""}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
              {l.unmatchedOptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {l.unmatchedOptions.map((w) => (
                    <span key={w} dir={ur ? "rtl" : "ltr"} lang={lang} className={`inline-flex items-center gap-1 rounded-full bg-accent/20 px-3 py-1 text-xs font-bold ${ur ? "font-urdu" : ""}`}>
                      {ur ? `“${w}” اس آئٹم کے آپشنز میں نہیں` : `“${w}” is not an option for this item`}
                      <button type="button" aria-label={`Dismiss ${w}`} className="cursor-pointer" onClick={() => line(i, { unmatchedOptions: l.unmatchedOptions.filter((x) => x !== w) })}>
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <input aria-label="Special instructions" placeholder="Special instructions (optional)" value={l.instructions} maxLength={200} onChange={(e) => line(i, { instructions: e.target.value })} className={field} />
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => patch({ lines: [...draft.lines, { key: key(), spoken: "", productId: "", suggestions: [], quantity: 1, instructions: "", optionIds: [], unmatchedOptions: [] }] })} className="cursor-pointer rounded-lg border border-dashed border-brand px-4 py-2 text-sm font-bold text-brand">
        + Add an item
      </button>
      <label className="block">
        <span className={label}>Order note (optional)</span>
        <input value={draft.note} maxLength={300} onChange={(e) => patch({ note: e.target.value })} className={field} />
      </label>
      <p className="text-right text-sm font-bold">Total {formatCost(totals.total)}</p>
    </div>
  );
}

function SaleEditor({ draft, set, catalog, lang }: Edit<SaleDraft>) {
  const patch = (p: Partial<SaleDraft>) => set({ ...draft, ...p });
  const line = (i: number, p: Partial<SaleDraft["lines"][number]>) => patch({ lines: draft.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const total = draft.lines.reduce((s, l) => s + (catalog.products.find((p) => p.id === l.productId)?.price ?? 0) * l.quantity, 0);
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {draft.lines.map((l, i) => (
          <li key={l.key} className="grid grid-cols-[1fr_5.5rem_auto] items-start gap-2 rounded-xl border border-line bg-white p-3">
            <div>
              <Pick name="Item" value={l.productId} suggestions={l.suggestions} invalid list={catalog.products} onChange={(id) => line(i, { productId: id, suggestions: [] })} />
              <Heard spoken={l.spoken} matched={!!l.productId} choices={l.suggestions.length} lang={lang} />
            </div>
            <input aria-label="Quantity" type="number" min={1} max={999} step={1} inputMode="numeric" value={l.quantity || ""} placeholder="Qty" onChange={(e) => line(i, { quantity: e.target.value === "" ? 0 : Math.floor(Number(e.target.value)) })} className={`${field} ${!(l.quantity >= 1) ? bad : ""}`} />
            <button type="button" aria-label="Remove this item" onClick={() => patch({ lines: draft.lines.filter((_, j) => j !== i) })} className="cursor-pointer rounded-lg border border-line px-3 py-2 font-bold">
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => patch({ lines: [...draft.lines, { key: key(), spoken: "", productId: "", suggestions: [], quantity: 1 }] })} className="cursor-pointer rounded-lg border border-dashed border-brand px-4 py-2 text-sm font-bold text-brand">
        + Add an item
      </button>
      <div>
        <span className={label}>Paid by</span>
        <Segment name="Paid by" value={draft.payment} invalid onChange={(v) => patch({ payment: v })} options={(["cash", "card", "online"] as const).map((m) => ({ id: m, name: PAYMENT_WORDS.en[m].replace(/^./, (c) => c.toUpperCase()) }))} />
      </div>
      <p className="text-right text-sm font-bold">Total {formatCost(total)}</p>
    </div>
  );
}

function PurchaseEditor({ draft, set, catalog, lang }: Edit<PurchaseDraft>) {
  const patch = (p: Partial<PurchaseDraft>) => set({ ...draft, ...p });
  const line = (i: number, p: Partial<PurchaseDraft["lines"][number]>) => patch({ lines: draft.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const total = draft.lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  return (
    <div className="space-y-4">
      <div>
        <span className={label}>Supplier (optional)</span>
        <Pick name="Supplier" value={draft.supplierId} suggestions={draft.supplierSuggestions} list={catalog.suppliers} placeholder="No supplier" onChange={(id) => patch({ supplierId: id, supplierSuggestions: [] })} />
        {draft.supplierSpoken && <Heard spoken={draft.supplierSpoken} matched={!!draft.supplierId} choices={draft.supplierSuggestions.length} lang={lang} />}
      </div>
      <ul className="space-y-3">
        {draft.lines.map((l, i) => {
          const item = catalog.stock.find((s) => s.id === l.itemId);
          const units = item ? recipeUnits(item.unit) : [l.unit].filter(Boolean);
          return (
            <li key={l.key} className="space-y-2 rounded-xl border border-line bg-white p-3">
              <div className="grid grid-cols-[1fr_auto] items-start gap-2">
                <div>
                  <Pick name="Stock item" value={l.itemId} suggestions={l.suggestions} invalid list={catalog.stock} onChange={(id) => { const next = catalog.stock.find((s) => s.id === id); line(i, { itemId: id, suggestions: [], unit: next && !recipeUnits(next.unit).includes(l.unit) ? next.unit : l.unit || next?.unit || "" }); }} />
                  <Heard spoken={l.spoken} matched={!!l.itemId} choices={l.suggestions.length} lang={lang} />
                </div>
                <button type="button" aria-label="Remove this item" onClick={() => patch({ lines: draft.lines.filter((_, j) => j !== i) })} className="cursor-pointer rounded-lg border border-line px-3 py-2 font-bold">
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-xs font-bold text-muted">Quantity</span>
                  <input inputMode="decimal" value={l.quantity} onChange={(e) => line(i, { quantity: e.target.value })} className={`${field} ${!(Number(l.quantity) > 0) ? bad : ""}`} />
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-muted">Unit</span>
                  <select value={l.unit} onChange={(e) => line(i, { unit: e.target.value })} className={field}>
                    {units.map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-bold text-muted">Price paid (Rs.)</span>
                  <input inputMode="decimal" value={l.amount} onChange={(e) => line(i, { amount: e.target.value })} className={`${field} ${!(Number(l.amount) > 0) ? bad : ""}`} />
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={() => patch({ lines: [...draft.lines, { key: key(), spoken: "", itemId: "", suggestions: [], quantity: "", unit: "", amount: "" }] })} className="cursor-pointer rounded-lg border border-dashed border-brand px-4 py-2 text-sm font-bold text-brand">
        + Add an item
      </button>
      <div>
        <span className={label}>Paid</span>
        <Segment name="Paid" value={draft.payment} onChange={(v) => patch({ payment: v })} options={[{ id: "cash", name: "Cash" }, ...(catalog.canCredit ? [{ id: "credit" as const, name: "On credit" }] : [])]} />
      </div>
      <label className="block">
        <span className={label}>Note (optional)</span>
        <input value={draft.note} maxLength={120} onChange={(e) => patch({ note: e.target.value })} className={field} />
      </label>
      <p className="text-right text-sm font-bold">Total {formatCost(total)}</p>
    </div>
  );
}

function ExpenseEditor({ draft, set, catalog, analysis, lang }: Edit<ExpenseDraft> & { analysis: Analysis }) {
  const patch = (p: Partial<ExpenseDraft>) => set({ ...draft, ...p });
  const cats = catalog.categories.map((c) => ({ id: c, name: c }));
  return (
    <div className="space-y-4">
      <div>
        <span className={label}>What it was for</span>
        <Pick name="Category" value={draft.category} suggestions={draft.categorySuggestions} invalid list={cats} onChange={(id) => patch({ category: id, categorySuggestions: [] })} />
        {draft.categorySpoken && <Heard spoken={draft.categorySpoken} matched={!!draft.category} choices={draft.categorySuggestions.length} lang={lang} />}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Amount (Rs.)</span>
          <input inputMode="decimal" value={draft.amount} onChange={(e) => patch({ amount: e.target.value })} className={`${field} ${!(Number(draft.amount) > 0) ? bad : ""}`} />
        </label>
        <label className="block">
          <span className={label}>Date</span>
          <input type="date" value={draft.date} max={analysis.date.today} onChange={(e) => patch({ date: e.target.value })} className={`${field} ${!draft.date || draft.date > analysis.date.today ? bad : ""}`} />
        </label>
      </div>
      <div>
        <span className={label}>Paid by</span>
        <Segment name="Paid by" value={draft.method} invalid onChange={(v) => patch({ method: v })} options={[{ id: "cash", name: "Cash from the drawer" }, { id: "bank", name: "Bank transfer" }, { id: "online", name: "Online" }, { id: "later", name: "Pay later (bill)" }]} />
      </div>
      {draft.method === "later" && (
        <label className="block">
          <span className={label}>Due date (optional)</span>
          <input type="date" value={draft.dueDate} onChange={(e) => patch({ dueDate: e.target.value })} className={field} />
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className={label}>{draft.category === WAGES ? "Who was paid" : "Who was paid (optional)"}</span>
          <input value={draft.payee} maxLength={80} onChange={(e) => patch({ payee: e.target.value })} className={`${field} ${draft.category === WAGES && !draft.payee.trim() ? bad : ""}`} />
        </label>
        <label className="block">
          <span className={label}>Branch</span>
          <select value={draft.branch} onChange={(e) => patch({ branch: e.target.value })} className={`${field} ${draft.method === "cash" && !draft.branch ? bad : ""}`}>
            {analysis.general && <option value="">Whole business</option>}
            {analysis.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        <span className={label}>Note (optional)</span>
        <input value={draft.note} maxLength={120} onChange={(e) => patch({ note: e.target.value })} className={field} />
      </label>
    </div>
  );
}
