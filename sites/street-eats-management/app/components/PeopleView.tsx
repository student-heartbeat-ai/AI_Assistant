import { canManage, MANAGES, ROLE_NAMES } from "@/lib/auth/roles";
import type { User } from "@/lib/auth/store";
import { ActiveForm, AddPersonForm, EditPersonForm, ResetPasswordForm } from "./forms";
import Sidebar from "./Sidebar";
import type { Branch } from "@/lib/branches/store";

export default function PeopleView({ user, users, branches }: { user: User; users: User[]; branches: Branch[] }) {
  const roles = MANAGES[user.role];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Users" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-4 sm:px-6">
          <h1 className="text-xl font-bold">Users</h1>
          <p className="mt-1 text-sm text-muted">Who can sign in, their role and their branch.</p>
        </header>
        <main className="grid max-w-6xl items-start gap-4 p-4 sm:p-6 xl:grid-cols-[1fr_1.2fr] xl:gap-6">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-bold">Add a user</h2>
            <AddPersonForm roles={roles} branches={branches} />
          </section>

          <section className="card min-w-0 p-5 sm:p-6">
            <h2 className="mb-2 text-lg font-bold">All users ({users.length})</h2>
            <ul>
              {users.map((person) => (
                <li key={person.id} className="border-b border-line py-3 last:border-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="mr-auto font-bold">{person.name}</p>
                    <p className="text-sm text-muted">
                      {ROLE_NAMES[person.role]} • {person.branchName} • {person.username}
                    </p>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${!person.active ? "bg-gray-100 text-muted" : person.mustChangePassword ? "bg-amber-100 text-amber-900" : "bg-good-soft text-good"}`}>
                      {!person.active ? "Sign-in off" : person.mustChangePassword ? "Not signed in yet" : "Active"}
                    </span>
                  </div>
                  {person.id !== user.id && canManage(user.role, person.role) && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm font-bold text-brand underline underline-offset-2">Change</summary>
                      <div className="mt-3 space-y-4 rounded-lg bg-page p-4">
                        <EditPersonForm
                          branches={branches}
                          person={{ id: person.id, name: person.name, role: person.role, branch: person.branch, active: person.active }}
                          roles={roles}
                        />
                        <ResetPasswordForm id={person.id} />
                        <ActiveForm id={person.id} active={person.active} />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}
