// A spreadsheet file Excel opens correctly, one row for each item bought.
import { csv } from "../csv";
import type { Purchase } from "./store";

/**
 * Cancelled purchases are left out, and each purchase's total, paid and owed
 * are on its first row only, so that adding up a column gives the right figure.
 * `day` turns a moment into the restaurant's date.
 */
export function purchaseRows(purchases: Purchase[], day: (at: Date) => string) {
  return csv([
    ["Date", "Purchase", "Branch", "Supplier", "Payment", "Item", "Quantity", "Unit", "Amount", "Purchase total", "Paid", "Owed", "Due date", "Recorded by"],
    ...purchases
      .filter((p) => p.status === "received")
      .flatMap((p) =>
        p.lines
          .filter((l) => l.quantity > 0)
          .map((l, i) => [
            day(p.at),
            Number(p.id),
            p.branchName,
            p.supplier,
            p.payment,
            l.name,
            l.quantity,
            l.unit,
            l.amount,
            i ? null : p.total,
            i ? null : p.paid,
            i ? null : Math.round((p.total - p.paid) * 100) / 100,
            p.dueDate,
            p.who,
          ]),
      ),
  ]);
}
