import type { User } from "@/lib/auth/store";
import type { BranchUse } from "@/lib/branches/store";
import { AddBranchForm, BranchActiveForm, RenameBranchForm } from "./branch-forms";
import Sidebar from "./Sidebar";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function BranchesView({ user, branches }: { user: User; branches: BranchUse[] }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Branches" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-5 sm:px-6">
          <h1 className="text-xl font-bold">Branches</h1>
          <p className="text-sm text-muted">Each branch has its own stock, products and sales. Call them whatever you like.</p>
        </header>
        <main className="max-w-3xl space-y-5 p-4 sm:p-6">
          <section className="card p-5">
            <h2 className="mb-3 text-lg font-bold">Add a branch</h2>
            <AddBranchForm />
          </section>
          <section className="card p-5">
            <h2 className="mb-2 text-lg font-bold">All branches ({branches.length})</h2>
            <ul>
              {branches.map((b) => (
                <li key={b.id} className="space-y-3 border-t border-line py-4">
                  <p className="flex flex-wrap items-center gap-3 text-sm text-muted">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${b.active ? "bg-good-soft text-good" : "bg-gray-100 text-ink"}`}>{b.active ? "Open" : "Closed"}</span>
                    {count(b.users, "user", "users")} • {count(b.stock, "stock item", "stock items")} • {count(b.products, "product", "products")}
                  </p>
                  <RenameBranchForm id={b.id} name={b.name} />
                  <BranchActiveForm id={b.id} name={b.name} active={b.active} users={b.users} />
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
