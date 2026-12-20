"use client";

import { useCallback, useOptimistic, useState, useTransition } from "react";
import type { State } from "@/lib/auth/actions";
import { removeChore, removeNote, removePlan, removeStars, tickChore, tickPlan } from "@/lib/board/actions";
import type { Actor, Chore, Note, Plan, StarAward, StarGoal } from "@/lib/board/rules";
import { groceries as startGroceries, type FamilyPerson } from "../data";
import { ChoreDialog, NoteDialog, PlanDialog } from "./AddDialogs";
import BoardCard from "./BoardCard";
import { ComingUp, Dinners } from "./cards";
import ChoresCard from "./ChoresCard";
import PlansCard from "./PlansCard";
import StarCard from "./StarCard";
import { addDays, formatDate, useNow } from "./today";
import { CardTitle } from "./ui";

const chipTints = ["bg-coral-soft", "bg-sun-soft", "bg-sky-soft", "bg-teal-soft", "bg-grape-soft"];

type Props = { people: FamilyPerson[]; me: Actor; plans: Plan[]; chores: Chore[]; awards: StarAward[]; goal: StarGoal; notes: Note[] };
type Tick = { id: string; done: boolean };
const addTick = (all: Record<string, boolean>, t: Tick) => ({ ...all, [t.id]: t.done });

export default function Dashboard({ people, me, plans, chores, awards, goal, notes }: Props) {
  const now = useNow();
  // Groceries are not saved yet.
  const [groceries, setGroceries] = useState(startGroceries);
  const [item, setItem] = useState("");
  const [adding, setAdding] = useState<"plan" | "chore" | "note" | null>(null);
  const close = useCallback(() => setAdding(null), []);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  // Ticks show at once, then the saved value takes over.
  const [planTicks, tickPlanNow] = useOptimistic({} as Record<string, boolean>, addTick);
  const [choreTicks, tickChoreNow] = useOptimistic({} as Record<string, boolean>, addTick);

  function send(change: () => Promise<State>, show?: () => void) {
    setError("");
    startTransition(async () => {
      show?.();
      const result = await change().catch((): State => ({ error: "That could not be saved. Please try again." }));
      if (result.error) setError(result.error);
    });
  }

  const today = now?.today ?? "";
  const shownPlans = plans.map((p) => ({ ...p, done: planTicks[p.id] ?? p.done }));
  const todayChores = chores
    .filter((c) => (c.daily ? c.date <= today : c.date === today))
    .map((c) => ({ ...c, done: choreTicks[c.id] ?? c.doneDates.includes(today) }));
  const planCount = shownPlans.filter((p) => p.date === today).length;
  const left = todayChores.filter((c) => !c.done).length;
  const greeting = !now ? "Hello" : now.hour < 12 ? "Good morning" : now.hour < 18 ? "Good afternoon" : "Good evening";
  const count = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;
  const choreText = todayChores.length === 0 ? "no chores" : left === 0 ? "all chores done" : `${count(left, "chore")} left`;

  function addItem(event: React.FormEvent) {
    event.preventDefault();
    const name = item.trim();
    if (!name) return;
    if (!groceries.some((g) => g.toLowerCase() === name.toLowerCase())) setGroceries([...groceries, name]);
    setItem("");
  }

  return (
    <div className="mx-auto max-w-[1120px] space-y-6">
      <header className="card flex items-center justify-between gap-6 bg-sun sm:px-9 sm:py-8">
        <div>
          <p className="min-h-5 text-sm font-extrabold tracking-wide uppercase">
            {today && `${formatDate(today, { weekday: "long" })} · ${formatDate(today, { month: "long", day: "numeric" })}`}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold sm:text-5xl">{greeting}, family!</h1>
          <p className="mt-2 min-h-7 text-lg">{today && `${count(planCount, "plan")} today and ${choreText}.`}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setAdding("plan")}
              className="cursor-pointer rounded-full border-2 border-ink bg-coral px-6 py-2.5 font-extrabold shadow-[2px_3px_0_var(--color-ink)]"
            >
              + Add a plan
            </button>
            <button type="button" onClick={() => setAdding("note")} className="cursor-pointer rounded-full border-2 border-ink bg-white px-6 py-2.5 font-extrabold">
              Send a family note
            </button>
          </div>
        </div>
        <svg viewBox="0 0 200 165" className="hidden w-48 shrink-0 md:block" stroke="var(--color-ink)" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
          <circle cx="157" cy="44" r="30" fill="white" />
          <path d="M157 2v12M157 74v12M115 44h12M187 44h12M128 15l8 8M186 15l-8 8M128 73l8-8M186 73l-8-8" />
          <path d="M6 155V85l61-45 61 45v70z" fill="var(--color-coral)" />
          <circle cx="67" cy="78" r="10" fill="white" />
          <rect x="49" y="106" width="36" height="49" rx="6" fill="var(--color-sky)" />
          <path d="M137 155v-14c0-28 41-28 41 0v14z" fill="var(--color-teal)" />
        </svg>
      </header>

      <p role="alert" className="font-extrabold text-[#b42318] empty:hidden">
        {error}
      </p>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {today ? (
          <>
            <PlansCard
              plans={shownPlans}
              people={people}
              me={me}
              today={today}
              onAdd={() => setAdding("plan")}
              onTick={(p, done) => send(() => tickPlan(p.id, done), () => tickPlanNow({ id: p.id, done }))}
              onRemove={(p) => window.confirm(`Remove "${p.title}"?`) && send(() => removePlan(p.id))}
            />
            <ChoresCard
              chores={todayChores}
              people={people}
              me={me}
              onAdd={() => setAdding("chore")}
              onTick={(c, done) => send(() => tickChore(c.id, today, done), () => tickChoreNow({ id: c.id, done }))}
              onRemove={(c) => window.confirm(c.daily ? `Remove "${c.title}" for every day?` : `Remove "${c.title}"?`) && send(() => removeChore(c.id))}
            />
          </>
        ) : (
          <>
            <section className="card bg-white font-bold text-muted">Loading plans…</section>
            <section className="card bg-white font-bold text-muted">Loading chores…</section>
          </>
        )}

        {today ? (
          <StarCard
            people={people}
            me={me}
            today={today}
            awards={awards}
            goal={goal}
            onRemove={(a) => window.confirm("Take these stars back?") && send(() => removeStars(a.id))}
          />
        ) : (
          <section className="card bg-grape-soft font-bold text-muted">Loading stars…</section>
        )}
      </div>

      <Dinners
        days={Array.from({ length: 7 }, (_, i) => (today ? `${formatDate(addDays(today, i), { weekday: "short" })}${i === 0 ? " · Today" : ""}` : "\u00a0"))}
      />

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <section className="card flex flex-col bg-white">
          <CardTitle>Grocery list</CardTitle>
          <ul className="flex flex-wrap gap-2">
            {groceries.map((g, i) => (
              <li key={g} className={`max-w-full rounded-full border-2 border-ink px-4 py-1.5 font-bold break-words ${chipTints[i % chipTints.length]}`}>
                {g}
              </li>
            ))}
          </ul>
          <form onSubmit={addItem} className="mt-auto flex gap-2 pt-6">
            <input
              value={item}
              onChange={(e) => setItem(e.target.value)}
              maxLength={40}
              aria-label="Grocery item"
              placeholder="Add an item…"
              className="min-w-0 flex-1 rounded-2xl border-2 border-ink bg-cream px-4 py-2.5"
            />
            <button type="submit" aria-label="Add item" className="size-12 shrink-0 cursor-pointer rounded-2xl border-2 border-ink bg-teal text-2xl font-extrabold">
              +
            </button>
          </form>
        </section>

        <BoardCard
          notes={notes}
          people={people}
          me={me}
          onAdd={() => setAdding("note")}
          onRemove={(n) => window.confirm("Remove this note?") && send(() => removeNote(n.id))}
        />
        <ComingUp />
      </div>
    
      {adding === "plan" && today && <PlanDialog people={people} me={me} today={today} onClose={close} />}
      {adding === "note" && <NoteDialog onClose={close} />}
      {adding === "chore" && today && <ChoreDialog people={people} me={me} today={today} onClose={close} />}
    </div>
  );
}
