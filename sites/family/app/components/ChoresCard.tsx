"use client";

import { canRemove, canTickChore, type Actor, type Chore } from "@/lib/board/rules";
import type { FamilyPerson } from "../data";
import { Avatar, CardTitle } from "./ui";

export type TodayChore = Chore & { done: boolean };

type Props = {
  chores: TodayChore[];
  people: FamilyPerson[];
  me: Actor;
  onAdd: () => void;
  onTick: (chore: TodayChore, done: boolean) => void;
  onRemove: (chore: TodayChore) => void;
};

export default function ChoresCard({ chores, people, me, onAdd, onTick, onRemove }: Props) {
  const done = chores.filter((c) => c.done).length;
  return (
    <section className="card flex flex-col bg-white">
      <CardTitle
        aside={
          <span className="rounded-full border-2 border-ink bg-teal-soft px-3 py-0.5 text-sm font-extrabold">
            {done} of {chores.length} done
          </span>
        }
      >
        Chore check
      </CardTitle>
      <div className="h-4.5 shrink-0 overflow-hidden rounded-full border-2 border-ink bg-cream" aria-hidden="true">
        <div className="h-full bg-teal transition-[width]" style={{ width: `${chores.length ? (done / chores.length) * 100 : 0}%` }} />
      </div>
      {chores.length === 0 && <p className="mt-4 font-bold text-muted">No chores today.</p>}
      <ul className="mt-3">
        {chores.map((chore) => {
          const owner = people.find((p) => p.id === chore.userId);
          const mine = canTickChore(me, chore);
          return (
            <li key={chore.id} className="flex items-center gap-2 py-1.5">
              <label className={`flex min-w-0 flex-1 items-center gap-3 pl-1 font-bold ${mine ? "cursor-pointer" : ""}`}>
                <input
                  type="checkbox"
                  checked={chore.done}
                  disabled={!mine}
                  onChange={(e) => onTick(chore, e.target.checked)}
                  className="size-5 shrink-0 accent-ink"
                />
                <span className="min-w-0">
                  <span className={`block break-words ${chore.done ? "text-muted line-through" : ""}`}>{chore.title}</span>
                  <span className="block text-xs font-extrabold text-muted">
                    {owner?.name}
                    {chore.daily ? " · every day" : ""}
                  </span>
                </span>
              </label>
              {owner && <Avatar who={owner} />}
              {canRemove(me, chore) && (
                <button type="button" onClick={() => onRemove(chore)} aria-label={`Remove ${chore.title}`} className="size-7 shrink-0 cursor-pointer rounded-full text-lg font-extrabold text-muted hover:bg-cream hover:text-ink">
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-4">
        <button type="button" onClick={onAdd} className="cursor-pointer rounded-full border-2 border-ink bg-white px-4 py-1.5 text-sm font-extrabold">
          + Add a chore
        </button>
      </div>
    </section>
  );
}
