import { canCancelSales } from "@/lib/auth/roles";
import type { User } from "@/lib/auth/store";
import { formatCost, formatDateTime } from "@/lib/format";
import { PAYMENT_NAMES } from "@/lib/sales/rules";
import type { Sale } from "@/lib/sales/store";
import { CancelSaleForm } from "./product-forms";
import SellScreen, { type MenuItem } from "./SellScreen";
import Sidebar from "./Sidebar";
import type { Branch } from "@/lib/branches/store";

export default function SalesView({ user, menu, recent, branches }: { user: User; menu: MenuItem[]; recent: Sale[]; branches: Branch[] }) {
  const canCancel = canCancelSales(user.role);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Sales" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-5 sm:px-6">
          <h1 className="text-xl font-bold">Sales</h1>
          <p className="text-sm text-muted">Completing a sale takes its ingredients out of stock.</p>
        </header>
        <main className="space-y-5 p-4 sm:p-6">
          {branches.length === 0 ? (
            <p className="card p-5">Your account is not set to a branch in use. Ask the Owner or an Admin to change it.</p>
          ) : (
            <SellScreen products={menu} branches={branches} />
          )}

          <section className="card p-4 sm:p-5">
            <h2 className="mb-2 text-lg font-bold">Recent sales</h2>
            {recent.length === 0 && <p className="text-muted">No sales yet.</p>}
            <ul>
              {recent.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
                  <div className={`min-w-0 flex-1 basis-48 ${s.cancelledAt ? "text-muted line-through" : ""}`}>
                    <p className="text-sm font-bold">{s.summary}</p>
                    <p className="text-xs text-muted">
                      #{s.id} • {formatDateTime(s.at)} • {s.who} • {PAYMENT_NAMES[s.payment]}
                      {branches.length > 1 && ` • ${s.branchName}`}
                    </p>
                  </div>
                  <p className={`font-bold ${s.cancelledAt ? "text-muted line-through" : ""}`}>{formatCost(s.total)}</p>
                  {s.cancelledAt ? <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold">Cancelled</span> : canCancel && (s.fromOrder ? <span className="text-xs text-muted">From an order</span> : <CancelSaleForm id={s.id} />)}
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
