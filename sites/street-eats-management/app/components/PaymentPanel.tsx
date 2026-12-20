"use client";

import { useRef, useState } from "react";
import { formatCost } from "@/lib/format";
import { payOrder } from "@/lib/orders/actions";
import { parseMoney, payable, round2 } from "@/lib/orders/rules";
import { restaurant } from "@/lib/restaurant";
import { input, newToken, primary } from "./forms";
import type { Wire } from "./order-parts";

/** Taking payment for a Completed order: cash with change, or card, with an optional tip and discount. */
export default function PaymentPanel({ order, onPaid }: { order: Wire; onPaid: (order: Wire) => void }) {
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [tip, setTip] = useState("");
  const [discount, setDiscount] = useState("");
  const [reason, setReason] = useState("");
  const [received, setReceived] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  // One press, one payment: the same token is sent again if the answer was lost.
  const token = useRef(newToken());

  const subtotal = order.subtotal ?? 0;
  const tipValue = tip.trim() ? parseMoney(tip) : 0;
  const discountValue = discount.trim() ? parseMoney(discount) : 0;
  const bad = tipValue === null || discountValue === null || (discountValue ?? 0) > subtotal;
  const money = payable(subtotal, order.taxRate, bad ? 0 : (discountValue ?? 0), bad ? 0 : (tipValue ?? 0));
  const cash = parseMoney(received);
  const short = method === "cash" && (cash === null || cash + 0.0001 < money.due);
  const change = method === "cash" && cash !== null && !short ? round2(cash - money.due) : 0;
  const needsReason = (discountValue ?? 0) > 0 && reason.trim().length < 3;
  const blocked = bad || short || needsReason || pending;

  async function complete() {
    setError("");
    setPending(true);
    try {
      const result = await payOrder({ id: order.id, token: token.current, method, discount, discountReason: reason, tip, received });
      if (result.status === "error") setError(result.message);
      else onPaid(result.order as unknown as Wire);
    } catch {
      setError("The payment was not saved. Check the connection and press again; it will not be charged twice.");
    } finally {
      setPending(false);
    }
  }

  const line = (label: string, value: string, strong?: boolean) => (
    <div className={`flex justify-between gap-4 ${strong ? "text-lg font-extrabold" : ""}`}>
      <dt>{label}</dt>
      <dd className="whitespace-nowrap">{value}</dd>
    </div>
  );

  return (
    <form
      className="mt-3 space-y-3 rounded-xl border-2 border-brand/30 bg-page p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!blocked) void complete();
      }}
    >
      <fieldset className="flex gap-2">
        <legend className="mb-1 text-sm font-bold">Payment method</legend>
        {(["cash", "card"] as const).map((m) => (
          <label key={m} className={`flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 px-4 font-bold ${method === m ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
            <input type="radio" name={`method-${order.id}`} className="sr-only" checked={method === m} onChange={() => setMethod(m)} />
            {method === m ? "✓ " : ""}
            {m === "cash" ? "Cash" : "Card"}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Discount ({restaurant.region.currency.symbol}), optional</span>
          <input className={input} inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Tip ({restaurant.region.currency.symbol}), optional</span>
          <input className={input} inputMode="decimal" value={tip} onChange={(e) => setTip(e.target.value)} />
        </label>
      </div>
      {(discountValue ?? 0) > 0 && (
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Reason for the discount</span>
          <input className={input} value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Regular customer, order was late" />
        </label>
      )}
      {bad && <p className="text-sm font-bold text-danger">Check the discount and tip. The discount cannot be more than {formatCost(subtotal)}.</p>}
      <dl className="space-y-0.5 text-sm">
        {line("Subtotal", formatCost(subtotal))}
        {(discountValue ?? 0) > 0 && !bad && line("Discount", `− ${formatCost(discountValue ?? 0)}`)}
        {order.taxRate > 0 && line(restaurant.region.salesTaxName, formatCost(money.tax))}
        {line("Total", formatCost(money.total), true)}
        {(tipValue ?? 0) > 0 && !bad && line("Tip", formatCost(tipValue ?? 0))}
        {line("To pay", formatCost(money.due), true)}
      </dl>
      {method === "cash" && (
        <div>
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Cash received ({restaurant.region.currency.symbol})</span>
            <input className={input} inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} />
          </label>
          <p role="status" aria-live="polite" className={`mt-2 rounded-lg px-3 py-2 text-lg font-extrabold ${short ? "bg-red-100 text-red-900" : "bg-good-soft text-good"}`}>
            {cash === null ? "Enter the cash received." : short ? `Short by ${formatCost(round2(money.due - cash))}. Cannot complete.` : `Change due: ${formatCost(change)}`}
          </p>
        </div>
      )}
      {needsReason && <p className="text-sm font-bold text-danger">Give the reason for the discount.</p>}
      {error && (
        <p role="alert" className="text-sm font-bold text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={blocked} className={`${primary} min-h-14 w-full text-lg`}>
        {pending ? "Saving…" : "Complete Sale"}
      </button>
    </form>
  );
}
