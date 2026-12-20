import Link from "next/link";
import { signOut } from "@/lib/auth/actions";
import type { FamilyPerson } from "../data";
import { Avatar, Soon } from "./ui";

const icons: Record<string, string> = {
  Home: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  Calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
  Chores: "M20 12v8H4V4h11M8 11l4 4 8-9",
  Meals: "M5 3v5a3 3 0 0 0 6 0V3M8 3v18M18 21V3c-3 2-4 6-3 11h3",
  Lists: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  Memories: "M4 5h16v14H4zM4 16l5-5 5 5 2-2 4 4M15 9h.01",
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function UserLinks({ canManage }: { canManage: boolean }) {
  const cls = "cursor-pointer font-extrabold underline underline-offset-2";
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
      {canManage && <Link href="/family" className={cls}>Family</Link>}
      <Link href="/account" className={cls}>Account</Link>
      <form action={signOut}>
        <button type="submit" className={cls}>Sign out</button>
      </form>
    </div>
  );
}

export default function Sidebar({ people, userName, canManage }: { people: FamilyPerson[]; userName: string; canManage: boolean }) {
  const link = "flex shrink-0 items-center gap-3 rounded-2xl border-2 px-4 py-2.5 font-extrabold";
  return (
    <aside className="border-b-2 border-ink bg-white p-4 lg:w-60 lg:shrink-0 lg:border-r-2 lg:border-b-0 lg:px-5 lg:py-7">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl border-2 border-ink bg-coral">
          <Icon d="M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5" />
        </span>
        <span className="font-display text-xl leading-tight font-semibold">Umais&apos;s Family</span>
        <div className="ml-auto lg:hidden">
          <UserLinks canManage={canManage} />
        </div>
      </div>

      <nav aria-label="Main" className="mt-4 flex gap-1 overflow-x-auto pb-1 lg:mt-7 lg:flex-col lg:gap-2 lg:overflow-visible">
        {Object.entries(icons).map(([name, d]) =>
          name === "Home" ? (
            <Link key={name} href="/" aria-current="page" className={`${link} border-ink bg-sun`}>
              <Icon d={d} />
              {name}
            </Link>
          ) : (
            <Soon key={name} className={`${link} border-transparent`}>
              <Icon d={d} />
              {name}
            </Soon>
          ),
        )}
      </nav>

      <section className="mt-6 hidden rounded-2xl border-2 border-ink bg-teal-soft p-4 lg:block">
        <h2 className="mb-3 font-extrabold">Our crew</h2>
        <div className="flex flex-wrap gap-2">
          {people.map((p) => (
            <Avatar key={p.id} who={p} size="size-11" />
          ))}
          {canManage && (
            <Link href="/family" aria-label="Add a family member" className="grid size-11 place-items-center rounded-full border-2 border-dashed border-ink bg-white text-xl font-extrabold">
              +
            </Link>
          )}
        </div>
      </section>

      <div className="mt-6 hidden lg:block">
        <p className="mb-2 font-bold">Signed in as {userName}</p>
        <UserLinks canManage={canManage} />
      </div>
    </aside>
  );
}
