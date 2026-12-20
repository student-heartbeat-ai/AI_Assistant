import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { canManageBranches, homePath } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/guard";
import { branchStore } from "@/lib/branches/store";
import BranchesView from "../components/BranchesView";

export const metadata: Metadata = { title: "Street Eats Management · Branches" };

async function Branches() {
  const user = await requireUser();
  if (!canManageBranches(user.role)) redirect(homePath(user.role));
  return <BranchesView user={user} branches={await branchStore().listWithUse()} />;
}

export default function BranchesPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Branches />
    </Suspense>
  );
}
