"use client";

// Pieces shared by the Kitchen display and the Order page.
import { TYPE_NAMES } from "@/lib/orders/rules";
import type { Order, OrderItem } from "@/lib/orders/store";

export type Wire = Omit<Order, "createdAt" | "statusAt" | "completedAt" | "payment"> & {
  createdAt: string | Date;
  statusAt: string | Date;
  completedAt: string | Date | null;
  payment: (Omit<NonNullable<Order["payment"]>, "at"> & { at: string | Date }) | null;
};

export const at = (value: string | Date) => new Date(value).getTime();

const clock = new Intl.DateTimeFormat("en-PK", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" });
export const timeOf = (value: string | Date) => clock.format(new Date(value));

export const whereTo = (o: Pick<Order, "type" | "tableName" | "customerName">) => (o.type === "dine_in" ? `Table ${o.tableName}` : o.customerName);
export const typeName = (o: Pick<Order, "type">) => TYPE_NAMES[o.type];

/** What the cook must see about one line: choices and notes stand out. */
export function Choices({ item, big }: { item: OrderItem; big?: boolean }) {
  const spice = item.options.filter((o) => o.purpose === "spice");
  const addons = item.options.filter((o) => o.purpose === "addon");
  const removals = item.options.filter((o) => o.purpose === "removal");
  const chip = big ? "px-2.5 py-1 text-base" : "px-2 py-0.5 text-sm";
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {spice.map((o) => (
        <span key={o.name} className={`rounded-md bg-orange-100 font-bold text-orange-900 ${chip}`}>
          Spice: {o.name}
        </span>
      ))}
      {addons.map((o) => (
        <span key={o.name} className={`rounded-md bg-good-soft font-bold text-good ${chip}`}>
          + {o.name}
        </span>
      ))}
      {removals.map((o) => (
        <span key={o.name} className={`rounded-md bg-red-100 font-bold text-red-900 ${chip}`}>
          No {o.name.replace(/^no\s+/i, "")}
        </span>
      ))}
      {item.instructions && (
        <span className={`w-full rounded-md border-2 border-accent bg-yellow-50 font-bold ${chip}`}>
          <span className="font-extrabold">Note:</span> {item.instructions}
        </span>
      )}
    </div>
  );
}
