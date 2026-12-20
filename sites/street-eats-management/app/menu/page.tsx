import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guard";
import { canEditMenu, homePath } from "@/lib/auth/roles";
import { branchAccess } from "@/lib/branches/store";
import { menuStore } from "@/lib/menu/store";
import { stockStore } from "@/lib/stock/store";
import MenuView, { TAB_NAMES, type Tab } from "../components/MenuView";

export const metadata: Metadata = { title: "Street Eats Management · Menu" };

type Search = Promise<Record<string, string | string[] | undefined>>;

async function Menu({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  if (!canEditMenu(user.role)) redirect(homePath(user.role));
  const asked = await searchParams;
  const { open } = await branchAccess(user.branch);
  if (open.length === 0) return <p className="p-10 text-center">There is no open branch. Add one under Branches.</p>;
  const tab: Tab = typeof asked.tab === "string" && asked.tab in TAB_NAMES ? (asked.tab as Tab) : "items";
  const branch = open.find((b) => b.id === asked.branch) ?? open[0];
  const ids = open.map((b) => b.id);
  const store = menuStore();
  const [categories, products, groups, tables, stock] = await Promise.all([
    store.categories(),
    store.products([branch.id]),
    store.groups(ids),
    store.tables([branch.id]),
    stockStore().listItems(ids, { costs: false }),
  ]);
  const items = stock.map((i) => ({ id: i.id, branch: i.branch, name: i.name, unit: i.unit, unitCost: null }));
  return <MenuView user={user} tab={tab} branch={branch} branches={open} categories={categories} products={products} groups={groups.filter((g) => g.branch === branch.id)} tables={tables} items={items} />;
}

export default function MenuPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Menu searchParams={searchParams} />
    </Suspense>
  );
}
