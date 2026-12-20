"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCost } from "@/lib/format";
import { cancelOrder, sendOrder } from "@/lib/orders/actions";
import { orderMoney, STATUS_NAMES, TYPE_NAMES, ORDER_TYPES, type OrderType } from "@/lib/orders/rules";
import type { MenuItem, Shortage } from "@/lib/orders/store";
import { restaurant } from "@/lib/restaurant";
import { input, newToken, primary, secondary } from "./forms";
import ItemDialog, { type Picked } from "./ItemDialog";
import { Choices, timeOf, typeName, whereTo, type Wire } from "./order-parts";
import PaymentPanel from "./PaymentPanel";
import Receipt from "./Receipt";

type Board = { now: number; orders: Wire[]; unavailable: Record<string, string> };
type Line = Picked & { key: number; item: MenuItem };
type Tab = "new" | "active" | "ready";

const POLL_MS = 3000;
let lineKey = 0;

const optionPrice = (line: Pick<Line, "item" | "optionIds">) =>
  line.item.groups.flatMap((g) => g.choices).filter((c) => line.optionIds.includes(c.id)).reduce((s, c) => s + c.price, 0);

const pill = (on: boolean) => `min-h-11 cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`;

export default function OrderScreen({
  branch,
  menu,
  tables,
  initial,
  taxRate,
  canCancel,
}: {
  branch: { id: string; name: string };
  menu: MenuItem[];
  tables: string[];
  initial: Board;
  taxRate: number;
  canCancel: boolean;
}) {
  const [orders, setOrders] = useState<Wire[]>(initial.orders);
  const [unavailable, setUnavailable] = useState(initial.unavailable);
  const [tab, setTab] = useState<Tab>("new");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [dialog, setDialog] = useState<{ item: MenuItem; line?: Line } | null>(null);
  const [type, setType] = useState<OrderType>("dine_in");
  const [table, setTable] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [short, setShort] = useState<Shortage[] | null>(null);
  const [sent, setSent] = useState("");
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<Wire | null>(null);
  const token = useRef(newToken());

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      try {
        const r = await fetch(`/orders/feed?branch=${encodeURIComponent(branch.id)}`, { cache: "no-store" });
        if (r.ok && !stopped) {
          const board: Board = await r.json();
          setOrders(board.orders);
          setUnavailable(board.unavailable);
        }
      } catch {
        // Offline for a moment: the next try will catch up.
      }
    };
    const timer = window.setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [branch.id]);

  const categories = useMemo(() => ["All", ...new Set(menu.map((m) => m.category))], [menu]);
  const shown = menu.filter((m) => (category === "All" || m.category === category) && m.name.toLowerCase().includes(search.trim().toLowerCase()));
  const money = orderMoney(lines.map((l) => ({ quantity: l.quantity, unitPrice: l.item.price, optionsPrice: optionPrice(l) })), taxRate);
  const active = orders.filter((o) => o.status === "new" || o.status === "in_progress");
  const ready = orders.filter((o) => o.status === "completed");

  const save = useCallback(
    (picked: Picked) => {
      if (!dialog) return;
      setShort(null);
      setSent("");
      setLines((all) =>
        dialog.line ? all.map((l) => (l.key === dialog.line!.key ? { ...l, ...picked } : l)) : [...all, { key: ++lineKey, item: dialog.item, ...picked }],
      );
      setDialog(null);
      setTab("new");
    },
    [dialog],
  );

  async function send(confirmShort: boolean) {
    setError("");
    setSent("");
    if (type === "dine_in" && !table.trim()) return setError("Choose the table.");
    if (type !== "dine_in" && !name.trim()) return setError("Enter the customer's name.");
    if (type === "delivery" && !phone.trim()) return setError("Enter the customer's phone number.");
    setSending(true);
    try {
      const result = await sendOrder({
        branch: branch.id,
        token: token.current,
        type,
        tableName: table,
        customerName: name,
        customerPhone: phone,
        note,
        lines: lines.map((l) => ({ productId: l.item.id, quantity: l.quantity, instructions: l.instructions, optionIds: l.optionIds })),
        expectedTotal: money.total,
        confirmShort,
      });
      if (result.status === "short") return setShort(result.shortages);
      if (result.status === "error") return setError(result.message);
      setSent(`Order #${result.ticket} sent to the kitchen.`);
      setLines([]);
      setShort(null);
      setNote("");
      setName("");
      setPhone("");
      setTable("");
      token.current = newToken();
    } catch {
      setError("The order was not sent. Check the connection and press Send again; it will not be sent twice.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid min-w-0 flex-1 gap-4 p-3 sm:p-5 lg:grid-cols-[1fr_22rem] xl:grid-cols-[1fr_27rem]">
      <section aria-label="Menu" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" aria-label="Search the menu" className={`${input} max-w-64`} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          {categories.map((c) => (
            <button key={c} type="button" aria-pressed={c === category} onClick={() => setCategory(c)} className={pill(c === category)}>
              {c}
            </button>
          ))}
        </div>
        {menu.length === 0 && <p className="card p-5 text-muted">There is nothing on the menu for this branch yet. Add items under Products.</p>}
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map((m) => {
            const why = m.unavailable ?? unavailable[m.id] ?? null;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!!why}
                onClick={() => setDialog({ item: m })}
                className="card flex min-h-28 cursor-pointer flex-col overflow-hidden text-left disabled:cursor-not-allowed disabled:opacity-55"
              >
                {m.imageAt && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/menu/image/${m.id}?v=${m.imageAt}`} alt="" className="h-24 w-full object-cover" />
                )}
                <span className="flex flex-1 flex-col gap-1 p-3">
                  <span className="font-bold leading-tight">{m.name}</span>
                  <span className="text-sm text-muted">{m.category}</span>
                  <span className="mt-auto font-extrabold">{formatCost(m.price)}</span>
                  {why && <span className="rounded-md bg-gray-200 px-2 py-0.5 text-xs font-bold">{why}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <aside aria-label="Orders" className="card h-fit min-w-0 p-3 sm:p-4 lg:sticky lg:top-4">
        <div role="tablist" className="mb-3 flex flex-wrap gap-2">
          <button role="tab" aria-selected={tab === "new"} className={pill(tab === "new")} onClick={() => setTab("new")}>
            New order{lines.length > 0 ? ` (${lines.reduce((s, l) => s + l.quantity, 0)})` : ""}
          </button>
          <button role="tab" aria-selected={tab === "active"} className={pill(tab === "active")} onClick={() => setTab("active")}>
            Active ({active.length})
          </button>
          <button role="tab" aria-selected={tab === "ready"} className={pill(tab === "ready")} onClick={() => setTab("ready")}>
            Ready for payment ({ready.length})
          </button>
        </div>

        {tab === "new" && (
          <div className="space-y-4">
            {sent && (
              <p role="status" className="rounded-lg bg-good-soft px-3 py-2 font-bold text-good">
                {sent}
              </p>
            )}
            {lines.length === 0 && !sent && <p className="text-sm text-muted">Choose items from the menu to start an order.</p>}
            <ul className="space-y-3">
              {lines.map((l) => (
                <li key={l.key} className="border-t border-line pt-3 first:border-0 first:pt-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-bold">
                      {l.quantity} × {l.item.name}
                    </p>
                    <p className="whitespace-nowrap font-bold">{formatCost((l.item.price + optionPrice(l)) * l.quantity)}</p>
                  </div>
                  <Choices
                    item={{
                      id: String(l.key),
                      productId: l.item.id,
                      name: l.item.name,
                      quantity: l.quantity,
                      unitPrice: l.item.price,
                      optionsPrice: optionPrice(l),
                      instructions: l.instructions,
                      options: l.item.groups.flatMap((g) => g.choices.filter((c) => l.optionIds.includes(c.id)).map((c) => ({ group: g.name, purpose: g.purpose, name: c.name, price: c.price }))),
                    }}
                  />
                  <div className="mt-2 flex gap-4 text-sm font-bold">
                    <button type="button" className="min-h-9 cursor-pointer underline underline-offset-2" onClick={() => setDialog({ item: l.item, line: l })}>
                      Edit
                    </button>
                    <button type="button" className="min-h-9 cursor-pointer underline underline-offset-2" onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}>
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <fieldset>
              <legend className="mb-1 text-sm font-bold">Order type</legend>
              <div className="flex gap-2">
                {ORDER_TYPES.map((t) => (
                  <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`${pill(type === t)} flex-1`}>
                    {TYPE_NAMES[t]}
                  </button>
                ))}
              </div>
            </fieldset>
            {type === "dine_in" ? (
              tables.length > 0 ? (
                <label className="block">
                  <span className="mb-1 block text-sm font-bold">Table</span>
                  <select className={input} value={table} onChange={(e) => setTable(e.target.value)}>
                    <option value="">Choose a table…</option>
                    {tables.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-sm font-bold">Table number</span>
                  <input className={input} value={table} maxLength={20} onChange={(e) => setTable(e.target.value)} />
                </label>
              )
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-bold">Customer name</span>
                  <input className={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
                </label>
                {type === "delivery" && (
                  <label className="block">
                    <span className="mb-1 block text-sm font-bold">Phone</span>
                    <input className={input} type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
                  </label>
                )}
              </div>
            )}
            <label className="block">
              <span className="mb-1 block text-sm font-bold">Order note</span>
              <textarea className={input} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything for the whole order" />
            </label>

            <dl className="space-y-1 border-t border-line pt-3">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{formatCost(money.subtotal)}</dd>
              </div>
              {taxRate > 0 && (
                <div className="flex justify-between">
                  <dt>
                    {restaurant.region.salesTaxName} ({taxRate}%)
                  </dt>
                  <dd>{formatCost(money.tax)}</dd>
                </div>
              )}
              <div className="flex justify-between text-xl font-extrabold">
                <dt>Total</dt>
                <dd>{formatCost(money.total)}</dd>
              </div>
            </dl>

            {short && (
              <div role="alert" className="rounded-lg border-2 border-danger bg-red-50 p-3 text-sm">
                <p className="font-bold">Stock is short for this order:</p>
                <ul className="list-disc pl-5">
                  {short.map((s) => (
                    <li key={s.name}>
                      {s.name}: needs {s.needed} {s.unit}, only {s.available} left
                    </li>
                  ))}
                </ul>
                <button type="button" disabled={sending} className={`${primary} mt-2`} onClick={() => send(true)}>
                  Send anyway
                </button>
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm font-bold text-danger">
                {error}
              </p>
            )}
            <button type="button" disabled={sending || lines.length === 0} onClick={() => send(false)} className={`${primary} min-h-14 w-full text-lg`}>
              {sending ? "Sending…" : "Send to Kitchen"}
            </button>
          </div>
        )}

        {tab === "active" && <OrderList orders={active} empty="No orders are being prepared." canCancel={canCancel} />}
        {tab === "ready" && <OrderList orders={ready} empty="No orders are waiting for payment." canCancel={canCancel} pay={(o) => setReceipt(o)} />}
      </aside>

      {dialog && <ItemDialog key={dialog.line?.key ?? dialog.item.id} item={dialog.item} start={dialog.line} onSave={save} onClose={() => setDialog(null)} />}
      {receipt && <Receipt order={receipt} branchName={branch.name} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function OrderList({ orders, empty, canCancel, pay }: { orders: Wire[]; empty: string; canCancel: boolean; pay?: (paid: Wire) => void }) {
  if (orders.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-3">
      {orders.map((o) => (
        <OrderCard key={o.id} order={o} canCancel={canCancel} pay={pay} />
      ))}
    </ul>
  );
}

function OrderCard({ order: o, canCancel, pay }: { order: Wire; canCancel: boolean; pay?: (paid: Wire) => void }) {
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    setError("");
    try {
      const result = await cancelOrder({ id: o.id, reason });
      if (result.status === "error") setError(result.message);
    } catch {
      setError("The order was not cancelled. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border-2 border-line p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xl font-extrabold">#{o.ticket}</span>
        <span className="rounded-md bg-gray-100 px-2 py-0.5 text-sm font-bold">{STATUS_NAMES[o.status]}</span>
        <span className="font-bold">
          {typeName(o)} • {whereTo(o)}
        </span>
        <span className="ml-auto text-sm text-muted">{timeOf(o.createdAt)}</span>
      </div>
      <ul className="mt-2 space-y-1.5">
        {o.items.map((i) => (
          <li key={i.id}>
            <div className="flex justify-between gap-3">
              <span className="font-bold">
                {i.quantity} × {i.name}
              </span>
              <span className="whitespace-nowrap">{formatCost(((i.unitPrice ?? 0) + (i.optionsPrice ?? 0)) * i.quantity)}</span>
            </div>
            <Choices item={i} />
          </li>
        ))}
      </ul>
      {o.note && <p className="mt-2 rounded-md bg-yellow-50 px-2 py-1 text-sm font-bold">Order note: {o.note}</p>}
      <p className="mt-2 text-right font-extrabold">Total {formatCost(o.total ?? 0)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {pay && (
          <button type="button" className={primary} aria-expanded={paying} onClick={() => setPaying(!paying)}>
            {paying ? "Hide payment" : "Take payment"}
          </button>
        )}
        {canCancel && (
          <button type="button" className={secondary} aria-expanded={cancelling} onClick={() => setCancelling(!cancelling)}>
            Cancel order
          </button>
        )}
      </div>
      {paying && pay && <PaymentPanel order={o} onPaid={pay} />}
      {cancelling && (
        <div className="mt-3 space-y-2 rounded-lg bg-red-50 p-3">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Why is it cancelled? (required)</span>
            <input className={input} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
          </label>
          {o.status !== "new" && <p className="text-sm">Cooking has started, so its ingredients will be written off as waste.</p>}
          {error && (
            <p role="alert" className="text-sm font-bold text-danger">
              {error}
            </p>
          )}
          <button type="button" disabled={busy || reason.trim().length < 3} onClick={cancel} className={primary}>
            Confirm cancel
          </button>
        </div>
      )}
    </li>
  );
}
