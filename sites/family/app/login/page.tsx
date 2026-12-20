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
      <section className="card bg-white">
        <h1 className="mb-4 font-display text-3xl font-semibold">Welcome home</h1>
        <SignInForm />
      </section>
      <Suspense>
        <SignedIn />
      </Suspense>
    </Shell>
  );
}
