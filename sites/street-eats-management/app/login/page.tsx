import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { SignInForm } from "../components/forms";
import Shell from "../components/Shell";

async function SignedIn() {
  if (await getCurrentUser()) redirect("/");
  return null;
}

export default function LoginPage() {
  return (
    <Shell>
      <section className="card p-6">
        <h1 className="mb-4 text-2xl font-bold">Sign in</h1>
        <SignInForm />
      </section>
      <p className="text-center text-sm text-white/70">Forgot your password? Ask the Owner or an Admin to reset it.</p>
      <Suspense>
        <SignedIn />
      </Suspense>
    </Shell>
  );
}
