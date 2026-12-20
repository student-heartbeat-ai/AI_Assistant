import { dinners, events } from "../data";
import { CardTitle, Soon } from "./ui";

export function Dinners({ days }: { days: string[] }) {
  return (
    <section className="card bg-white">
      <CardTitle aside={<Soon className="text-sm font-extrabold underline underline-offset-2">Plan next week</Soon>}>What&apos;s for dinner</CardTitle>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {dinners.map((d, i) => (
          <li key={d.meal} className={`min-h-30 rounded-2xl border-2 border-ink p-3.5 ${d.tint}`}>
            <p className="text-xs font-extrabold tracking-wide text-muted uppercase">{days[i]}</p>
            <p className="mt-2 font-display text-lg leading-tight font-semibold">{d.meal}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ComingUp() {
  return (
    <section className="card bg-sky">
      <CardTitle>Coming up</CardTitle>
      <ul className="space-y-3">
        {events.map((e) => (
          <li key={e.title} className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3">
            <span className={`grid w-14 shrink-0 place-items-center rounded-xl border-2 border-ink py-1 leading-none ${e.color}`}>
              <span className="text-xs font-extrabold uppercase">{e.month}</span>
              <span className="mt-1 font-display text-2xl font-semibold">{e.day}</span>
            </span>
            <span className="font-extrabold">{e.title}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
