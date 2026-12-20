"use client";

import { useState } from "react";
import { canRemove, canTickPlan, type Actor, type Plan } from "@/lib/board/rules";
import type { FamilyPerson } from "../data";
import { addDays, formatDate, formatTime } from "./today";
import { CardTitle } from "./ui";

const softColor: Record<string, string> = {
  "bg-sky": "bg-sky-soft",
  "bg-coral": "bg-coral-soft",
  "bg-sun": "bg-sun-soft",
  "bg-teal": "bg-teal-soft",
  "bg-grape": "bg-grape-soft",
  "bg-pink": "bg-coral-soft",
};

type Props = {
  plans: Plan[];
  people: FamilyPerson[];
  me: Actor;
  today: string;
  onAdd: () => void;
  onTick: (plan: Plan, done: boolean) => void;
  onRemove: (plan: Plan) => void;
};

export default function PlansCard({ plans, people, me, today, onAdd, onTick, onRemove }: Props) {
  const [week, setWeek] = useState(false);
  const shown = plans.filter((p) => (week ? p.date >= today : p.date === today));
  const weekEnd = addDays(today, 6);
  const heading = (date: string) =>
    date > weekEnd ? "Later" : date === today ? "Today" : formatDate(date, { weekday: "long", month: "short", day: "numeric" });

  return (
    <section className="card flex flex-col bg-white">
      <CardTitle
        aside={
          <button type="button" onClick={() => setWeek(!week)} className="cursor-pointer text-sm font-extrabold underline underline-offset-2">
            {week ? "Today only" : "See week"}
          </button>
        }
      >
        {week ? "This week's plans" : "Today's plans"}
      </CardTitle>
      {shown.length === 0 && <p className="font-bold text-muted">{week ? "Nothing planned yet." : "Nothing planned today."}</p>}
      <ul className="space-y-2.5">
        {shown.map((plan, i) => {
          const who = people.filter((p) => plan.people.includes(p.id));
          const color = plan.everyone ? "bg-teal" : (who[0]?.color ?? "bg-sky");
          const newDay = week && (i === 0 || heading(shown[i - 1].date) !== heading(plan.date));
          return (
            <li key={plan.id}>
              {newDay && <p className="mb-1.5 text-xs font-extrabold tracking-wide text-muted uppercase">{heading(plan.date)}</p>}
              <div className={`flex items-center gap-2.5 rounded-2xl px-3 py-2.5 ${softColor[color]}`}>
                {canTickPlan(me, plan) ? (
                  <input
                    type="checkbox"
                    checked={plan.done}
                    onChange={(e) => onTick(plan, e.target.checked)}
                    aria-label={`Done: ${plan.title}`}
                    className="size-5 shrink-0 cursor-pointer accent-ink"
                  />
                ) : (
                  <span className={`size-4 shrink-0 rounded-full border-2 border-ink ${color}`} aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`font-bold break-words ${plan.done ? "text-muted line-through" : ""}`}>{plan.title}</p>
                  <p className="text-xs font-extrabold text-muted">
                    {week && plan.date > weekEnd ? `${formatDate(plan.date, { month: "short", day: "numeric" })} · ` : ""}
                    {formatTime(plan.time)} · {plan.everyone ? "All" : who.map((p) => p.name).join(" · ")}
                  </p>
                </div>
                {canRemove(me, plan) && (
                  <button type="button" onClick={() => onRemove(plan)} aria-label={`Remove ${plan.title}`} className="size-7 shrink-0 cursor-pointer rounded-full text-lg font-extrabold text-muted hover:bg-white hover:text-ink">
                    ×
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-4">
        <button type="button" onClick={onAdd} className="cursor-pointer rounded-full border-2 border-ink bg-white px-4 py-1.5 text-sm font-extrabold">
          + Add a plan
        </button>
      </div>
    </section>
  );
}
