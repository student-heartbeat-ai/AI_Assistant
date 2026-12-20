import Link from "next/link";
import { canSeeCosts } from "@/lib/auth/roles";
import type { User } from "@/lib/auth/store";
import { formatCost, formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import { KIND_NAMES, oneUnit, stockStatus } from "@/lib/stock/rules";
import type { Movement, StockItem } from "@/lib/stock/store";
import Sidebar from "./Sidebar";
import { EditItemForm, ItemActiveForm, RecordForm } from "./stock-forms";
import StockBadge from "./StockBadge";

const head = "bg-gray-50 px-2.5 py-2.5 text-left font-bold first:rounded-l-md last:rounded-r-md";
const cell = "border-b border-line px-2.5 py-3 align-top";

/** Sales and purchases are named as such; other changes by their kind. */
function what(m: Movement) {
  if (m.fromSale) return m.kind === "used" ? "Sold" : "Sale cancelled";
  if (m.fromOrder) return m.kind === "used" ? "Used in an order" : m.kind === "wasted" ? "Wasted: order cancelled" : "Order cancelled";
  if (m.fromPurchase) return m.kind === "used" ? "Purchase cancelled" : "Purchased";
  return KIND_NAMES[m.kind];
}

function changeText(m: Movement) {
  if (m.kind === "edited" || m.kind === "removed" || m.kind === "restored") return "";
  return `${m.change > 0 ? "+" : ""}${formatQuantity(m.change)} ${m.unit}`;
}

export default function ItemView({ user, item, history }: { user: User; item: StockItem; history: Movement[] }) {
  const costs = canSeeCosts(user.role);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Inventory" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-5 sm:px-6">
          <Link href="/inventory" className="text-sm font-bold underline underline-offset-2">
            ← Inventory
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold">{item.name}</h1>
            {item.active && <StockBadge status={stockStatus(item)} />}
          </div>
          <p className="text-sm text-muted">
            {item.category} • {item.branchName}
          </p>
        </header>
        <main className="max-w-3xl space-y-5 p-4 sm:p-6">
          {!item.active && (
            <section className="card flex flex-wrap items-center gap-3 p-5">
              <p className="mr-auto font-bold">This item was removed from the stock list.</p>
              <ItemActiveForm id={item.id} active={false} name={item.name} />
            </section>
          )}

          <section className="card p-5">
            <p className="text-sm text-muted">In stock</p>
            <p className="text-3xl font-bold">
              {formatQuantity(item.quantity)} {item.unit}
            </p>
            <p className="text-sm text-muted">
              Low at {formatQuantity(item.reorderLevel)} {item.unit}
              {costs && item.unitCost !== null && ` • ${formatCost(item.unitCost)} per ${oneUnit(item.unit)} • worth ${formatMoney(item.quantity * item.unitCost)}`}
            </p>
            {item.active && (
              <div className="mt-4 border-t border-line pt-4">
                <RecordForm id={item.id} unit={item.unit} />
              </div>
            )}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 text-lg font-bold">History</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr>
                    <th className={`${head} hidden sm:table-cell`}>When</th>
                    <th className={`${head} hidden sm:table-cell`}>Who</th>
                    <th className={head}>What</th>
                    <th className={`${head} text-right`}>Change</th>
                    <th className={`${head} text-right`}>Left</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((m) => (
                    <tr key={m.id}>
                      <td className={`${cell} hidden whitespace-nowrap sm:table-cell`}>{formatDateTime(m.at)}</td>
                      <td className={`${cell} hidden sm:table-cell`}>{m.who}</td>
                      <td className={cell}>
                        {what(m)}
                        {m.note && <span className="block text-muted">{m.note}</span>}
                        {/* On a phone these sit here instead of in their own columns. */}
                        <span className="block text-xs text-muted sm:hidden">
                          {m.who} • {formatDateTime(m.at)}
                        </span>
                      </td>
                      <td className={`${cell} text-right whitespace-nowrap`}>{changeText(m)}</td>
                      <td className={`${cell} text-right whitespace-nowrap`}>
                        {formatQuantity(m.quantityAfter)} {m.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {item.active && (
            <details className="card p-5">
              <summary className="cursor-pointer text-lg font-bold">Change details or remove</summary>
              <div className="mt-4 space-y-5">
                <EditItemForm item={item} costs={costs} />
                <div className="border-t border-line pt-4">
                  <ItemActiveForm id={item.id} active name={item.name} />
                </div>
              </div>
            </details>
          )}
        </main>
      </div>
    </div>
  );
}
