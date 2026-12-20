import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { canSeeCosts, canWorkStock, homePath } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/guard";
import { branchAccess } from "@/lib/branches/store";
import { stockStore } from "@/lib/stock/store";
import ItemView from "../../components/ItemView";

export const metadata: Metadata = { title: "Street Eats Management · Stock item" };

async function Item({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!canWorkStock(user.role)) redirect(homePath(user.role));
  const { id } = await params;
  // Another branch's item looks the same as one that does not exist.
  const item = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? await stockStore().getItem(id, (await branchAccess(user.branch)).ids, { costs: canSeeCosts(user.role) })
    : null;
  if (!item) notFound();
  return <ItemView user={user} item={item} history={await stockStore().history(item.id, 100)} />;
}

export default function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Item params={params} />
    </Suspense>
  );
}
