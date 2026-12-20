"use client";

import { useCallback, useEffect, useState } from "react";
import { giveStars, setStarGoal } from "@/lib/board/actions";
import { canGiveStars, type Actor, type StarAward, type StarGoal } from "@/lib/board/rules";
import type { FamilyPerson } from "../data";
import { Buttons, Dialog } from "./AddDialogs";
import { Field, input, Message, useForm } from "./forms";
import { weekStart } from "./today";
import { Avatar, CardTitle } from "./ui";

type Props = {
  people: FamilyPerson[];
  me: Actor;
  today: string;
  awards: StarAward[];
  goal: StarGoal;
  onRemove: (award: StarAward) => void;
};

const small = "cursor-pointer rounded-full border-2 border-ink bg-white px-4 py-1.5 text-sm font-extrabold";

export default function StarCard({ people, me, today, awards, goal, onRemove }: Props) {
  const [open, setOpen] = useState<"give" | "goal" | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const parent = canGiveStars(me);
  const children = people.filter((p) => p.child);
  const since = weekStart(today);
  const thisWeek = awards.filter((a) => a.date >= since && children.some((c) => c.id === a.childId));
  const total = (id: string) => thisWeek.filter((a) => a.childId === id).reduce((sum, a) => sum + a.stars, 0);
  const name = (id: string) => children.find((c) => c.id === id)?.name;

  return (
    <section className="card flex flex-col bg-grape-soft">
      <CardTitle aside={<span className="text-sm font-extrabold text-muted">This week</span>}>Star chart</CardTitle>
      {children.length === 0 && <p className="mb-4 font-bold text-muted">Add a child to start the chart.</p>}
      <ul className="space-y-3">
        {children.map((who) => {
          const stars = total(who.id);
          return (
            <li key={who.id} className="flex items-center gap-3">
              <Avatar who={who} size="size-11" />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex justify-between gap-2 font-extrabold">
                  <span className="truncate">{who.name}</span>
                  <span className="shrink-0">
                    {stars} {stars === 1 ? "star" : "stars"}
                    {stars >= goal.stars && " 🎉"}
                  </span>
                </div>
                <div className="h-4 overflow-hidden rounded-full border-2 border-ink bg-white" aria-hidden="true">
                  <div className="h-full bg-grape transition-[width]" style={{ width: `${Math.min(100, (stars / goal.stars) * 100)}%` }} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {thisWeek.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-extrabold underline underline-offset-2">What the stars were for</summary>
          <ul className="mt-2 space-y-1 text-sm font-bold">
            {thisWeek.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 break-words">
                  {name(a.childId)}: +{a.stars}
                  {a.note && ` for ${a.note}`}
                </span>
                {parent && (
                  <button type="button" onClick={() => onRemove(a)} aria-label={`Take back ${a.stars} stars from ${name(a.childId)}`} className="size-7 shrink-0 cursor-pointer rounded-full text-lg font-extrabold text-muted hover:bg-white hover:text-ink">
                    ×
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-auto pt-4">
        <p className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-ink bg-white px-4 py-3 font-bold">
          <svg viewBox="0 0 24 24" className="size-6 shrink-0 fill-sun stroke-ink" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.1-5.6 3.1 1.3-6.2L3 9.5l6.3-.7z" />
          </svg>
          <span className="min-w-0 break-words">
            {goal.stars} stars unlocks <strong className="font-extrabold">{goal.reward}</strong>
          </span>
        </p>
        {parent && (
          <div className="mt-3 flex flex-wrap gap-2">
            {children.length > 0 && (
              <button type="button" onClick={() => setOpen("give")} className={small}>
                + Give stars
              </button>
            )}
            <button type="button" onClick={() => setOpen("goal")} className={small}>
              Change reward
            </button>
          </div>
        )}
      </div>

      {open === "give" && <GiveDialog childList={children} today={today} onClose={close} />}
      {open === "goal" && <GoalDialog goal={goal} onClose={close} />}
    </section>
  );
}

function GiveDialog({ childList, today, onClose }: { childList: FamilyPerson[]; today: string; onClose: () => void }) {
  const { state, pending, props } = useForm(giveStars);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title="Give stars" onClose={onClose}>
      <form {...props} className="space-y-4">
        <input type="hidden" name="date" value={today} />
        <label className="block">
          <span className="mb-1 block font-extrabold">Who earned them?</span>
          <select name="childId" className={input}>
            {childList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-extrabold">How many?</span>
          <select name="stars" defaultValue="1" className={input}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "star" : "stars"}
              </option>
            ))}
          </select>
        </label>
        <Field label="What for? (optional)" name="note" required={false} maxLength={80} autoComplete="off" />
        <Message state={state} />
        <Buttons pending={pending} label="Give stars" onClose={onClose} />
      </form>
    </Dialog>
  );
}

function GoalDialog({ goal, onClose }: { goal: StarGoal; onClose: () => void }) {
  const { state, pending, props } = useForm(setStarGoal);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title="Change reward" onClose={onClose}>
      <form {...props} className="space-y-4">
        <Field label="Stars needed" name="stars" type="number" min={1} max={200} defaultValue={goal.stars} />
        <Field label="Reward" name="reward" maxLength={60} defaultValue={goal.reward} autoComplete="off" />
        <Message state={state} />
        <Buttons pending={pending} label="Save reward" onClose={onClose} />
      </form>
    </Dialog>
  );
}
