import Link from "next/link";
import { formatMoney, formatNumber, formatQuantity } from "@/lib/format";
import type { Dashboard } from "@/lib/sales/store";
import { stockStatus } from "@/lib/stock/rules";
import type { StockItem } from "@/lib/stock/store";
import StockBadge from "./StockBadge";

const head = "bg-gray-50 px-2.5 py-2.5 text-left font-bold first:rounded-l-md last:rounded-r-md";
const cell = "border-b border-line px-2.5 py-3";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card min-w-0 p-5">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

const none = <p className="text-sm text-muted">No sales in this period yet.</p>;

export function TopItems({ items }: { items: Dashboard["top"] }) {
  return (
    <Card title="Top-Selling Items">
      {items.length === 0 ? (
        none
      ) : (
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <th className={head}>Item Name</th>
              <th className={head}>Category</th>
              <th className={head}>Units</th>
              <th className={`${head} text-right`}>Revenue</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={`${item.name} ${item.category}`}>
                <td className={cell}>{item.name}</td>
                <td className={cell}>{item.category}</td>
                <td className={cell}>{formatNumber(item.units)}</td>
                <td className={`${cell} text-right whitespace-nowrap`}>{formatMoney(item.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function StockUsed({ items }: { items: Dashboard["used"] }) {
  const branches = new Set(items.map((i) => i.branch)).size > 1;
  return (
    <Card title="Stock Used by Sales">
      {items.length === 0 ? (
        none
      ) : (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr>
                <th className={head}>Stock item</th>
                <th className={`${head} text-right`}>Deducted</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={`${i.itemId} ${i.unit}`}>
                  <td className={cell}>
                    <Link href={`/inventory/${i.itemId}`}>{i.name}</Link>
                    {branches && <span className="block text-xs text-muted">{i.branchName}</span>}
                  </td>
                  <td className={`${cell} text-right whitespace-nowrap`}>
                    {formatQuantity(i.quantity)} {i.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function LowStock({ items }: { items: StockItem[] }) {
  const shown = items.slice(0, 6);
  // The branch is named only when items from more than one are listed.
  const branches = new Set(items.map((s) => s.branch)).size > 1;
  return (
    <Card title="Low-Stock Alerts">
      {items.length === 0 && <p className="text-sm text-muted">Nothing is running low.</p>}
      <ul className="text-sm">
        {shown.map((s) => (
          <li key={s.id} className="flex items-center gap-3 border-b border-line px-2.5 py-3">
            <Link href={`/inventory/${s.id}`} className="min-w-0 flex-1">
              {s.name}
              {branches && <span className="block text-xs text-muted">{s.branchName}</span>}
            </Link>
            <span className="whitespace-nowrap">
              {formatQuantity(s.quantity)} {s.unit}
              {s.quantity > 0 && " left"}
            </span>
            <StockBadge status={stockStatus(s)} />
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-bold">
        <Link href="/inventory" className="underline underline-offset-2">
          {items.length > shown.length ? `See all ${items.length} low items` : "Open inventory"}
        </Link>
        {items.length > 0 && (
          <Link href="/purchasing" className="underline underline-offset-2">
            Order more
          </Link>
        )}
      </p>
    </Card>
  );
}
