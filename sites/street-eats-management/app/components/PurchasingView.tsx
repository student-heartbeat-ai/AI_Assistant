import type { User } from "@/lib/auth/store";
import type { Branch } from "@/lib/branches/store";
import { formatCost, formatDateTime, formatDay, formatQuantity } from "@/lib/format";
import type { Purchase, Supplier } from "@/lib/purchasing/store";
import { CancelPurchaseForm, PayForm, ReceiveForm, SupplierActiveForm, SupplierForm } from "./purchase-actions";
import PurchaseForm, { type BuyItem } from "./purchase-form";
import Sidebar from "./Sidebar";
import { Icon } from "./ui";

const download = "rounded-lg border border-line bg-white px-4 py-2 text-sm font-bold";
const open = "cursor-pointer text-sm font-bold underline underline-offset-2";

const summary = (p: Purchase) =>
  p.lines
    .filter((l) => l.quantity > 0)
    .map((l) => `${formatQuantity(l.quantity)} ${l.unit} ${l.name}`)
    .join(", ");

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="card p-4 sm:p-5">
      <summary className="flex cursor-pointer items-center gap-2 text-lg font-bold">
        <Icon name="plus" />
        {title}
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}

/** For people who may not see money owed, the page passes no `unpaid` and hides what is paid. */
export default function PurchasingView({
  user,
  manages,
  branches,
  items,
  suppliers,
  waiting,
  unpaid,
  recent,
}: {
  user: User;
  manages: boolean;
  branches: Branch[];
  items: BuyItem[];
  suppliers: Supplier[];
  waiting: Purchase[];
  unpaid: Purchase[];
  recent: Purchase[];
}) {
  const choices = suppliers.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, creditDays: s.creditDays }));
  const owed = unpaid.reduce((sum, p) => sum + p.total - p.paid, 0);
  const overdue = unpaid.filter((p) => p.overdue).reduce((sum, p) => sum + p.total - p.paid, 0);
  const many = branches.length > 1;

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Purchasing" />
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-5 sm:px-6">
          <div className="mr-auto">
            <h1 className="text-xl font-bold">Purchasing</h1>
            <p className="text-sm text-muted">What you buy goes into stock here.</p>
          </div>
          {manages && (
            <>
              <a href="/purchasing/export" download className={download}>
                Download purchases
              </a>
              <a href="/purchasing/export?what=owed" download className={download}>
                Download unpaid
              </a>
            </>
          )}
        </header>
        <main className="space-y-5 p-4 sm:p-6">
          {branches.length === 0 ? (
            <p className="card p-5">Your account is not set to a branch in use. Ask the Owner or an Admin to change it.</p>
          ) : (
            <>
              <section className="card p-4 sm:p-5">
                <h2 className="text-lg font-bold">Quick purchase</h2>
                <p className="mb-4 text-sm text-muted">For things already in hand, such as a market run.</p>
                <PurchaseForm kind="buy" items={items} suppliers={choices} branches={branches} manages={manages} />
              </section>
              {manages && (
                <Fold title="New order">
                  <p className="mb-4 text-sm text-muted">Nothing changes in stock until the goods are received.</p>
                  <PurchaseForm kind="order" items={items} suppliers={choices} branches={branches} manages={manages} />
                </Fold>
              )}
            </>
          )}

          <section className="card p-4 sm:p-5">
            <h2 className="mb-2 text-lg font-bold">Waiting to arrive</h2>
            {waiting.length === 0 && <p className="text-sm text-muted">No open orders.</p>}
            <ul>
              {waiting.map((p) => (
                <li key={p.id} className="space-y-2 border-t border-line py-3">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="text-sm font-bold">
                        #{p.id} • {p.supplier ?? "No supplier"}
                        {many && ` • ${p.branchName}`}
                      </p>
                      <p className="text-sm">{summary(p)}</p>
                      <p className="text-xs text-muted">
                        Ordered {formatDateTime(p.at)} by {p.who}
                        {p.note && ` • ${p.note}`}
                      </p>
                    </div>
                    {manages && p.total > 0 && <p className="text-sm">About {formatCost(p.total)}</p>}
                    {manages && <CancelPurchaseForm id={p.id} received={false} />}
                  </div>
                  <details>
                    <summary className={open}>Receive</summary>
                    <div className="mt-3">
                      <ReceiveForm order={{ id: p.id, payment: p.payment, lines: p.lines }} manages={manages} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>

          {manages && (
            <section className="card p-4 sm:p-5">
              <div className="mb-2 flex flex-wrap items-baseline gap-x-4">
                <h2 className="mr-auto text-lg font-bold">Owed to suppliers</h2>
                <p className="text-lg font-bold">{formatCost(owed)}</p>
              </div>
              {overdue > 0 && <p className="mb-2 text-sm font-bold text-danger">{formatCost(overdue)} is past its due date.</p>}
              {unpaid.length === 0 && <p className="text-sm text-muted">Nothing is owed.</p>}
              <ul>
                {unpaid.map((p) => (
                  <li key={p.id} className="space-y-2 border-t border-line py-3">
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-sm font-bold">{p.supplier}</p>
                        <p className="text-xs text-muted">
                          #{p.id} • bought {formatDateTime(p.at)}
                          {many && ` • ${p.branchName}`}
                          {p.paid > 0 && ` • ${formatCost(p.paid)} of ${formatCost(p.total)} paid`}
                        </p>
                      </div>
                      {p.dueDate && (
                        <p className={`text-sm ${p.overdue ? "font-bold text-danger" : ""}`}>
                          {p.overdue ? "Overdue, was due" : "Due"} {formatDay(p.dueDate)}
                        </p>
                      )}
                      <p className="font-bold">{formatCost(p.total - p.paid)}</p>
                    </div>
                    <details>
                      <summary className={open}>Record a payment</summary>
                      <div className="mt-3">
                        <PayForm id={p.id} owed={Math.round((p.total - p.paid) * 100) / 100} />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card p-4 sm:p-5">
            <h2 className="mb-2 text-lg font-bold">{manages ? "Recent purchases" : "Your recent purchases"}</h2>
            {recent.length === 0 && <p className="text-sm text-muted">No purchases yet.</p>}
            <ul>
              {recent.map((p) => {
                const cancelled = p.status === "cancelled";
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-3">
                    <div className={`min-w-0 flex-1 basis-48 ${cancelled ? "text-muted line-through" : ""}`}>
                      <p className="text-sm font-bold">{summary(p) || "Nothing received"}</p>
                      <p className="text-xs text-muted">
                        #{p.id} • {formatDateTime(p.at)} • {p.who} • {p.supplier ?? "Market"}
                        {many && ` • ${p.branchName}`}
                        {p.note && ` • ${p.note}`}
                      </p>
                    </div>
                    <p className={`font-bold ${cancelled ? "text-muted line-through" : ""}`}>{formatCost(p.total)}</p>
                    {cancelled ? (
                      <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold">Cancelled</span>
                    ) : (
                      manages && (
                        <>
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${p.paid >= p.total ? "bg-good-soft text-good" : "bg-accent"}`}>
                            {p.paid >= p.total ? "Paid" : p.paid > 0 ? "Part paid" : "Unpaid"}
                          </span>
                          <CancelPurchaseForm id={p.id} received />
                        </>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {manages && (
            <section className="card p-4 sm:p-5">
              <h2 className="mb-2 text-lg font-bold">Suppliers</h2>
              {suppliers.length === 0 && <p className="mb-3 text-sm text-muted">No suppliers yet. Market runs do not need one.</p>}
              <ul>
                {suppliers.map((s) => (
                  <li key={s.id} className="space-y-2 border-t border-line py-3">
                    <div className="flex flex-wrap items-baseline gap-x-4">
                      <p className={`mr-auto text-sm font-bold ${s.active ? "" : "text-muted"}`}>
                        {s.name}
                        {!s.active && " (not in use)"}
                      </p>
                      <p className="text-xs text-muted">
                        {s.phone && `${s.phone} • `}
                        {s.creditDays === null ? "Cash only" : `Credit, ${s.creditDays} days to pay`}
                      </p>
                    </div>
                    <details>
                      <summary className={open}>Edit</summary>
                      <div className="mt-3 space-y-3">
                        <SupplierForm supplier={s} />
                        <SupplierActiveForm id={s.id} active={s.active} />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-line pt-4">
                <h3 className="mb-3 font-bold">Add a supplier</h3>
                <SupplierForm />
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
