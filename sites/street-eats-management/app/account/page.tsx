import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { canManagePeople, canSeeDashboard, canSell, canTakeOrders, canWorkStock, homePath, ROLE_NAMES } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { PasswordForm } from "../components/forms";
import Shell from "../components/Shell";
import VoiceMic from "../components/VoiceMic";

async function Account() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const temporary = user.mustChangePassword;
  // Kitchen users only come here to choose their own password.
  if (!temporary && user.role === "kitchen") redirect("/kitchen");
  const dashboard = canSeeDashboard(user.role);

  return (
    <>
      {!temporary && <VoiceMic role={user.role} />}
      {!temporary && !dashboard && (
        <section className="card p-6">
          <h1 className="text-2xl font-bold">Welcome, {user.name}</h1>
          <p className="mt-2 text-muted">You are signed in as {ROLE_NAMES[user.role]}.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {canTakeOrders(user.role) && (
              <Link href="/orders" className="rounded-lg bg-accent px-5 py-2.5 font-bold">
                New order
              </Link>
            )}
            {canSell(user.role) && (
              <Link href="/sales" className="rounded-lg bg-accent px-5 py-2.5 font-bold">
                New sale
              </Link>
            )}
            {canWorkStock(user.role) && (
              <Link href="/inventory" className="rounded-lg border border-line px-5 py-2.5 font-bold">
                Open inventory
              </Link>
            )}
          </div>
        </section>
      )}
      {!temporary && canManagePeople(user.role) && (
        <Link href="/people" className="card flex items-center justify-between gap-3 p-5 font-bold">
          Manage users and roles
          <span aria-hidden="true">→</span>
        </Link>
      )}
      <section className="card p-6">
        <h2 className="mb-1 text-xl font-bold">{temporary ? `Welcome, ${user.name}` : "Change your password"}</h2>
        <p className="mb-4 text-sm text-muted">
          {temporary ? "Choose your own password to continue." : `${user.username} • ${ROLE_NAMES[user.role]} • ${user.branchName}`}
        </p>
        <PasswordForm temporary={temporary} />
      </section>
      <div className="flex items-center justify-between gap-3 text-sm font-bold text-white">
        {!temporary ? (
          <Link href={homePath(user.role)} className="underline underline-offset-2">
            {dashboard ? "← Back to the dashboard" : user.role === "cashier" ? "← Back to orders" : "← Back to inventory"}
          </Link>
        ) : (
          <span />
        )}
        <form action={signOut}>
          <button type="submit" className="cursor-pointer underline underline-offset-2">
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}

export default function AccountPage() {
  return (
    <Shell>
      <Suspense fallback={<p className="text-center text-white">Loading…</p>}>
        <Account />
      </Suspense>
    </Shell>
  );
}
