"use client";

import { useEffect, useRef } from "react";
import { formatCost } from "@/lib/format";
import { restaurant } from "@/lib/restaurant";
import { STATUS_NAMES } from "@/lib/orders/rules";
import { PAYMENT_NAMES } from "@/lib/sales/rules";
import { Choices, timeOf, typeName, whereTo, type Wire } from "./order-parts";
import { primary, secondary } from "./forms";

const stamp = new Intl.DateTimeFormat(restaurant.region.locale, { dateStyle: "medium", timeStyle: "short", timeZone: restaurant.region.timeZone });

/** A printable receipt for a paid order. Printing shows only the receipt. */
export default function Receipt({ order, branchName, onClose }: { order: Wire; branchName: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const p = order.payment;
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  if (!p) return null;

  const row = (label: string, value: string, strong?: boolean) => (
    <div className={`flex justify-between gap-4 ${strong ? "text-base font-extrabold" : ""}`}>
      <span>{label}</span>
      <span className="whitespace-nowrap">{value}</span>
    </div>
  );

  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(26rem,calc(100vw-1.5rem))] rounded-2xl p-0 backdrop:bg-black/50">
      <div className="no-print border-b border-line bg-good-soft px-5 py-3">
        <p className="font-extrabold text-good">Paid. Sale complete.</p>
        {p.method === "cash" && p.change > 0 && <p className="text-lg font-extrabold">Give change: {formatCost(p.change)}</p>}
      </div>
      <div className="receipt space-y-2 bg-white p-5 text-sm">
        <div className="text-center">
          <p className="text-lg font-extrabold">{restaurant.name}</p>
          <p>{branchName}</p>
          <p>{stamp.format(new Date(p.at))}</p>
        </div>
        <p className="border-y border-dashed border-ink py-1 text-center font-bold">
          Order #{order.ticket} • {typeName(order)}
          {whereTo(order) ? ` • ${whereTo(order)}` : ""}
        </p>
        <ul className="space-y-1.5">
          {order.items.map((i) => (
            <li key={i.id}>
              {row(`${i.quantity} × ${i.name}`, formatCost(((i.unitPrice ?? 0) + (i.optionsPrice ?? 0)) * i.quantity))}
              <Choices item={i} />
            </li>
          ))}
        </ul>
        {order.note && <p>Note: {order.note}</p>}
        <div className="space-y-0.5 border-t border-dashed border-ink pt-2">
          {row("Subtotal", formatCost(p.subtotal))}
          {p.discount > 0 && row(`Discount (${p.discountReason})`, `− ${formatCost(p.discount)}`)}
          {p.tax > 0 && row(restaurant.region.salesTaxName, formatCost(p.tax))}
          {row("Total", formatCost(p.total), true)}
          {p.tip > 0 && row("Tip", formatCost(p.tip))}
          {row("Paid by " + PAYMENT_NAMES[p.method], formatCost(p.total + p.tip))}
          {p.method === "cash" && row("Cash received", formatCost(p.received))}
          {p.method === "cash" && row("Change", formatCost(p.change))}
        </div>
        <p className="pt-2 text-center">Thank you! • {STATUS_NAMES[order.status]} at {timeOf(p.at)}</p>
      </div>
      <div className="no-print flex gap-3 border-t border-line px-5 py-4">
        <button type="button" className={`${primary} flex-1`} onClick={() => window.print()}>
          Print receipt
        </button>
        <button type="button" className={secondary} onClick={() => ref.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
}
