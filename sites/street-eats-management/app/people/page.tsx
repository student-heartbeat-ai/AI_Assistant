import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guard";
import { listBranches } from "@/lib/branches/store";
import { canManagePeople } from "@/lib/auth/roles";
import { store } from "@/lib/auth/store";
import PeopleView from "../components/PeopleView";

async function People() {
  const user = await requireUser();
  if (!canManagePeople(user.role)) redirect("/");
  return <PeopleView user={user} users={await store().listUsers()} branches={await listBranches()} />;
}

export default function PeoplePage() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <People />
    </Suspense>
  );
}
