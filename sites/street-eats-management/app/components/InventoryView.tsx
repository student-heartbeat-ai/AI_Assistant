import Link from "next/link";
import { canSeeCosts } from "@/lib/auth/roles";
import type { User } from "@/lib/auth/store";
import type { StockItem } from "@/lib/stock/store";
import Sidebar from "./Sidebar";
import { AddItemForm, ItemActiveForm } from "./stock-forms";
import StockList from "./StockList";
import type { Branch } from "@/lib/branches/store";

export default function InventoryView({ user, items, removed, branches }: { user: User; items: StockItem[]; removed: StockItem[]; branches: Branch[] }) {
  const costs = canSeeCosts(user.role);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Inventory" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-5 sm:px-6">
          <h1 className="text-xl font-bold">Inventory</h1>
          <p className="text-sm text-muted">What is in stock, what has been used and what is running low.</p>
        </header>
        <main className="max-w-5xl space-y-5 p-4 sm:p-6">
          {branches.length === 0 ? (
            <p className="card p-5">Your account is not set to a branch in use. Ask the Owner or an Admin to change it.</p>
          ) : (
            <>
              <details className="card p-5">
                <summary className="cursor-pointer text-lg font-bold">+ Add a stock item</summary>
                <div className="mt-4">
                  <AddItemForm branches={branches} costs={costs} />
                </div>
              </details>

              <StockList items={items} branches={branches} costs={costs} />

              {removed.length > 0 && (
                <details className="card p-5">
                  <summary className="cursor-pointer font-bold">Removed items ({removed.length})</summary>
                  <ul className="mt-2">
                    {removed.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
                        <Link href={`/inventory/${item.id}`} className="min-w-0 flex-1">
                          {item.name}
                          <span className="block text-xs text-muted">{item.branchName}</span>
                        </Link>
                        <ItemActiveForm id={item.id} active={false} name={item.name} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
