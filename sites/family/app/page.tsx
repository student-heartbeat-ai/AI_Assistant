import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guard";
import { canManageFamily } from "@/lib/auth/roles";
import { store } from "@/lib/auth/store";
import { loadChores, loadNotes, loadPlans, loadStarGoal, loadStars } from "@/lib/board/store";
import Dashboard from "./components/Dashboard";
import Sidebar from "./components/Sidebar";
import { toPeople } from "./data";

async function Home() {
  const user = await requireUser();
  const users = await store().listUsers();
  // The head of household adds the family before there is a dashboard to show.
  if (canManageFamily(user.role) && users.length === 1) redirect("/family");
  const people = toPeople(users.filter((u) => u.active));
  const [plans, chores, awards, goal, notes] = await Promise.all([loadPlans(), loadChores(), loadStars(), loadStarGoal(), loadNotes()]);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar people={people} userName={user.name} canManage={canManageFamily(user.role)} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <Dashboard people={people} me={{ id: user.id, role: user.role }} plans={plans} chores={chores} awards={awards} goal={goal} notes={notes} />
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Home />
    </Suspense>
  );
}
