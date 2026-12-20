import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/guard";
import { canManageFamily, ROLE_NAMES } from "@/lib/auth/roles";
import { store } from "@/lib/auth/store";
import { ActiveForm, AddMemberForm, EditMemberForm, ResetPasswordForm } from "../components/forms";
import Shell from "../components/Shell";

async function Family() {
  const user = await requireUser();
  if (!canManageFamily(user.role)) redirect("/");
  const users = await store().listUsers();
  const members = users.filter((u) => u.role !== "head");

  return (
    <>
      <section className="card bg-sun">
        <h1 className="font-display text-3xl font-semibold">{members.length ? "Your family" : "Add your family"}</h1>
        <p className="mt-1">
          {members.length
            ? "Add more people, or change who can sign in."
            : `Welcome, ${user.name}. Add each person once, then your dashboard appears.`}
        </p>
        {members.length > 0 && (
          <Link href="/" className="mt-4 inline-block rounded-full border-2 border-ink bg-white px-5 py-2 font-extrabold">
            Go to dashboard →
          </Link>
        )}
      </section>

      <section className="card bg-white">
        <h2 className="mb-4 font-display text-xl font-semibold">New family member</h2>
        <AddMemberForm />
      </section>

      <ul className="space-y-4">
        {users.map((u) => (
          <li key={u.id} className="card bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-xl font-semibold">{u.name}</p>
              <p className="text-sm font-extrabold text-muted">
                {ROLE_NAMES[u.role]} · {u.username}
                {!u.active && " · sign-in is off"}
                {u.active && u.mustChangePassword && " · not signed in yet"}
              </p>
            </div>
            {u.role !== "head" && (
              <details className="mt-2">
                <summary className="cursor-pointer font-extrabold underline underline-offset-2">Change</summary>
                <div className="mt-4 space-y-5">
                  <EditMemberForm id={u.id} name={u.name} role={u.role} />
                  <ResetPasswordForm id={u.id} />
                  <ActiveForm id={u.id} active={u.active} />
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>

      <form action={signOut} className="text-center">
        <button type="submit" className="cursor-pointer font-extrabold underline underline-offset-2">Sign out</button>
      </form>
    </>
  );
}

export default function FamilyPage() {
  return (
    <Shell wide>
      <Suspense fallback={<p className="text-center">Loading…</p>}>
        <Family />
      </Suspense>
    </Shell>
  );
}
