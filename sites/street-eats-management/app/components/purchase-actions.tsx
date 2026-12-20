"use client";

// Receiving, paying, cancelling and suppliers.

import { startTransition, useActionState, useRef, useState, useTransition } from "react";
import { formatCost } from "@/lib/format";
import { cancelPurchase, paySupplier, receivePurchase, saveSupplier, setSupplierActive, type State } from "@/lib/purchasing/actions";
import { Field, input, Message, newToken, primary, secondary, Select, useForm } from "./forms";
import { PriceFields, reprice, type Priced } from "./purchase-form";

type Order = {
  id: string;
  payment: "cash" | "credit";
  lines: { id: string; name: string; unit: string; quantity: number; amount: number | null }[];
};

/** `manages` also gets the prices filled in; others type what they were charged. */
export function ReceiveForm({ order, manages }: { order: Order; manages: boolean }) {
  const [rows, setRows] = useState<Priced[]>(() =>
    order.lines.map((l) => {
      const quantity = String(l.quantity);
      return l.amount === null ? { quantity, price: "", total: "" } : reprice({ quantity, price: "", total: "" }, "total", String(l.amount));
    }),
  );
  const [payment, setPayment] = useState(order.payment);
  const [dueDate, setDueDate] = useState("");
  const [state, setState] = useState<State>({});
  const [pending, start] = useTransition();
  const total = rows.reduce((sum, r) => sum + (Number(r.total) || 0), 0);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const request = {
      id: order.id,
      payment: manages ? payment : null,
      dueDate: manages && payment === "credit" ? dueDate : "",
      lines: order.lines.map((l, i) => ({ lineId: l.id, quantity: Number(rows[i].quantity), amount: Number(rows[i].quantity) > 0 ? Number(rows[i].total) : 0 })),
    };
    start(async () => {
      try {
        setState(await receivePurchase(request));
      } catch {
        setState({ error: "Could not reach the server. Refresh the page to see whether it was received." });
      }
    });
  };

  return (
    <form onSubmit={submit} autoComplete="off" className="space-y-4">
      <p className="text-sm text-muted">Change the figures to match what was delivered. Use 0 for anything that did not come.</p>
      <ul className="space-y-3">
        {order.lines.map((line, i) => (
          <li key={line.id} className="border-t border-line pt-3">
            <p className="mb-2 text-sm font-bold">{line.name}</p>
            <div className="grid grid-cols-3 items-end gap-2">
              <PriceFields
                row={rows[i]}
                unit={line.unit}
                needed={Number(rows[i].quantity) > 0}
                onChange={(field, value) => setRows((all) => all.map((r, at) => (at === i ? reprice(r, field, value) : r)))}
              />
            </div>
          </li>
        ))}
      </ul>
      {manages && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Payment</span>
            <select value={payment} onChange={(e) => setPayment(e.target.value === "credit" ? "credit" : "cash")} className={input}>
              <option value="cash">Cash</option>
              <option value="credit">On credit (pay later)</option>
            </select>
          </label>
          {payment === "credit" && (
            <Field label="Due date (optional)" type="date" required={false} value={dueDate} onChange={(e) => setDueDate(e.target.value)} hint="Empty uses the supplier's days to pay." />
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Saving…" : "Receive into stock"}
        </button>
        <p className="ml-auto font-bold">Total {formatCost(total)}</p>
      </div>
      <Message state={state} />
    </form>
  );
}

export function CancelPurchaseForm({ id, received }: { id: string; received: boolean }) {
  const { state, pending, props } = useForm(cancelPurchase, false);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        const question = received ? `Cancel purchase #${id}? What it added is taken back out of stock.` : `Cancel order #${id}?`;
        if (!window.confirm(question)) return e.preventDefault();
        props.onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="cursor-pointer text-sm font-bold underline underline-offset-2 disabled:opacity-60">
        {received ? "Cancel purchase" : "Cancel order"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function PayForm({ id, owed }: { id: string; owed: number }) {
  const [state, run, pending] = useActionState<State, FormData>(paySupplier, {});
  // One token per payment, so a second press records it once.
  const token = useRef<string | null>(null);
  return (
    <form
      autoComplete="off"
      onChange={() => (token.current = null)}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        data.set("token", (token.current ??= newToken()));
        startTransition(() => run(data));
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      {/* A new amount owed starts the field again. */}
      <div key={owed} className="flex flex-wrap items-end gap-3">
        <div className="min-w-32 flex-1">
          <Field label="Amount paid" name="amount" type="number" inputMode="decimal" min={0.01} max={owed} step={0.01} defaultValue={owed} />
        </div>
        <Select label="Paid by" name="method" options={[["cash", "Cash"], ["bank", "Bank transfer"], ["online", "Online"]]} />
        <button type="submit" disabled={pending} className={primary}>
          Record payment
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

type Supplier = { id: string; name: string; phone: string; creditDays: number | null };

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const { state, pending, props } = useForm(saveSupplier, !supplier);
  return (
    <form {...props} autoComplete="off" className="space-y-3">
      {supplier && <input type="hidden" name="id" value={supplier.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Supplier name" name="name" maxLength={80} defaultValue={supplier?.name} />
        <Field label="Phone (optional)" name="phone" type="tel" maxLength={30} required={false} defaultValue={supplier?.phone} />
        <Field label="Days to pay" name="creditDays" type="number" min={0} max={365} step={1} required={false} defaultValue={supplier?.creditDays ?? ""} hint="Leave empty if they want cash." />
      </div>
      <Message state={state} />
      <button type="submit" disabled={pending} className={supplier ? secondary : primary}>
        {supplier ? "Save" : "Add supplier"}
      </button>
    </form>
  );
}

export function SupplierActiveForm({ id, active }: { id: string; active: boolean }) {
  const { state, pending, props } = useForm(setSupplierActive, false);
  return (
    <form {...props}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Stop using" : "Use again"}
      </button>
      <Message state={state} />
    </form>
  );
}
