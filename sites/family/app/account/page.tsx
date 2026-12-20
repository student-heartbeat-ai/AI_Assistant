import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { PasswordForm } from "../components/forms";
import Shell from "../components/Shell";

async function Account() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <>
      <section className="card bg-white">
        <h1 className="mb-1 font-display text-3xl font-semibold">{user.mustChangePassword ? `Hi ${user.name}!` : "Your account"}</h1>
        <p className="mb-4 text-muted">
          {user.mustChangePassword ? "Choose your own password to continue." : `Signed in as ${user.username}.`}
        </p>
        <PasswordForm temporary={user.mustChangePassword} />
      </section>
      <div className="flex items-center justify-between gap-3 font-extrabold">
        {user.mustChangePassword ? <span /> : (
          <Link href="/" className="underline underline-offset-2">← Back to the dashboard</Link>
        )}
        <form action={signOut}>
          <button type="submit" className="cursor-pointer underline underline-offset-2">Sign out</button>
        </form>
      </div>
    </>
  );
}

export default function AccountPage() {
  return (
    <Shell>
      <Suspense fallback={<p className="text-center">Loading…</p>}>
        <Account />
      </Suspense>
    </Shell>
  );
}
