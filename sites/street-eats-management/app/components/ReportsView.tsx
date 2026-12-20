import Link from "next/link";
import type { User } from "@/lib/auth/store";
import { formatCost, formatDateTime, formatNumber } from "@/lib/format";
import { STATUS_NAMES, TYPE_NAMES, type OrderType, type Status } from "@/lib/orders/rules";
import type { Reports } from "@/lib/orders/store";
import Sidebar from "./Sidebar";

export const PERIODS = [7, 30, 90] as const;

const pill = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm font-bold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`;

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {note && <p className="text-sm text-muted">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

const minutes = (value: number | null) => (value === null ? "—" : `${Math.round(value * 10) / 10} min`);

export default function ReportsView({ user, reports, days, from, to }: { user: User; reports: Reports; days: number; from: string; to: string }) {
  const total = reports.byType.reduce((s, t) => s + t.sales, 0);
  const label = (type: string) => (type === "quick" ? "Quick till sales" : (TYPE_NAMES[type as OrderType] ?? type));
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Reports" />
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-5 sm:px-6">
          <div className="mr-auto">
            <h1 className="text-xl font-bold">Reports</h1>
            <p className="text-sm text-muted">
              {from} to {to}
            </p>
          </div>
          <nav aria-label="Period" className="flex gap-2">
            {PERIODS.map((p) => (
              <Link key={p} href={`/reports?days=${p}`} aria-current={p === days ? "page" : undefined} className={pill(p === days)}>
                Last {p} days
              </Link>
            ))}
          </nav>
        </header>
        <main className="grid gap-5 p-4 sm:p-6 xl:grid-cols-2">
          <Card title="Sales by order type" note="What was sold, after discounts, without tax and tips.">
            {reports.byType.every((t) => t.orders === 0) && <p className="text-sm text-muted">No sales in this period.</p>}
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1">Type</th>
                  <th className="py-1 text-right">Orders</th>
                  <th className="py-1 text-right">Sales</th>
                  <th className="py-1 text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {reports.byType.map((t) => (
                  <tr key={t.type} className="border-t border-line">
                    <td className="py-2 font-bold">{label(t.type)}</td>
                    <td className="py-2 text-right">{formatNumber(t.orders)}</td>
                    <td className="py-2 text-right">{formatCost(t.sales)}</td>
                    <td className="py-2 text-right">{total > 0 ? `${Math.round((t.sales / total) * 100)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card title="Popular add-ons" note="Paid orders only.">
            {reports.addons.length === 0 && <p className="text-sm text-muted">No add-ons were sold in this period.</p>}
            <ol className="space-y-1">
              {reports.addons.map((a) => (
                <li key={`${a.group}-${a.name}`} className="flex justify-between gap-3 border-t border-line py-2 text-sm">
                  <span>
                    <span className="font-bold">{a.name}</span> <span className="text-muted">{a.group}</span>
                  </span>
                  <span className="whitespace-nowrap">
                    {formatNumber(a.times)} sold • {formatCost(a.revenue)}
                  </span>
                </li>
              ))}
            </ol>
          </Card>

          <Card title="Kitchen time" note="From the order being sent to the kitchen marking it Completed.">
            {reports.kitchen.orders === 0 ? (
              <p className="text-sm text-muted">No finished orders in this period.</p>
            ) : (
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <dt className="text-sm text-muted">Average</dt>
                  <dd className="text-2xl font-extrabold">{minutes(reports.kitchen.averageMinutes)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted">Slowest</dt>
                  <dd className="text-2xl font-extrabold">{minutes(reports.kitchen.slowest)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted">Orders</dt>
                  <dd className="text-2xl font-extrabold">{formatNumber(reports.kitchen.orders)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-muted">Over 15 minutes</dt>
                  <dd className="text-2xl font-extrabold">{formatNumber(reports.kitchen.late)}</dd>
                </div>
              </dl>
            )}
          </Card>

          <Card title="Cancelled orders" note="Unpaid orders cancelled by a Manager or the Owner, with the reason.">
            {reports.cancelled.length === 0 && <p className="text-sm text-muted">No orders were cancelled in this period.</p>}
            <ul>
              {reports.cancelled.map((c) => (
                <li key={c.id} className="border-t border-line py-2 text-sm">
                  <p>
                    <span className="font-bold">#{c.ticket}</span> • {c.branchName} • {formatCost(c.total)} • {formatDateTime(new Date(c.at))} • by {c.who}
                  </p>
                  <p>Reason: {c.reason}</p>
                  <p className="text-muted">
                    Was {STATUS_NAMES[c.status as Status] ?? c.status}
                    {c.cooked ? ". Cooking had started, so the ingredients were written off as waste." : ". Ingredients were put back in stock."}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </main>
      </div>
    </div>
  );
}
