import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import { canCancelOrders, canTakeOrders, homePath } from "@/lib/auth/roles";
import { branchAccess } from "@/lib/branches/store";
import { COMPLETED_MINUTES } from "@/lib/orders/rules";
import { orderStore } from "@/lib/orders/store";
import { restaurant } from "@/lib/restaurant";
import OrderScreen from "../components/OrderScreen";
import Sidebar from "../components/Sidebar";

export const metadata: Metadata = { title: "Street Eats Management · Orders" };

type Search = Promise<Record<string, string | string[] | undefined>>;

async function Orders({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  if (!canTakeOrders(user.role)) redirect(homePath(user.role));
  const asked = await searchParams;
  const { open, ids } = await branchAccess(user.branch);
  const mine = open.filter((b) => ids.includes(b.id));
  const branch = mine.find((b) => b.id === asked.branch) ?? mine[0];
  const store = orderStore();
  const [menu, tables, board] = branch
    ? await Promise.all([store.menu(branch.id, ids), store.tables(branch.id, ids), store.board([branch.id], { kitchen: false, minutes: COMPLETED_MINUTES })])
    : [[], [], { now: 0, orders: [], unavailable: {} }];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Orders" />
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-4 sm:px-6">
          <div className="mr-auto">
            <h1 className="text-xl font-bold">Orders</h1>
            <p className="text-sm text-muted">Take an order, send it to the kitchen and take payment when it is ready.</p>
          </div>
          {mine.length > 1 &&
            mine.map((b) => (
              <Link key={b.id} href={`/orders?branch=${encodeURIComponent(b.id)}`} aria-current={b.id === branch?.id ? "page" : undefined} className={`rounded-full border px-4 py-1.5 text-sm font-bold ${b.id === branch?.id ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
                {b.name}
              </Link>
            ))}
        </header>
        {branch ? (
          <OrderScreen key={branch.id} branch={{ id: branch.id, name: branch.name }} menu={menu} tables={tables} initial={board} taxRate={restaurant.region.salesTaxRate} canCancel={canCancelOrders(user.role)} />
        ) : (
          <p className="p-10 text-center">There is no open branch for this account.</p>
        )}
      </div>
    </div>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}
