"use client";

import { canRemove, type Actor, type Note } from "@/lib/board/rules";
import type { FamilyPerson } from "../data";
import { CardTitle } from "./ui";

type Props = { notes: Note[]; people: FamilyPerson[]; me: Actor; onAdd: () => void; onRemove: (note: Note) => void };

const styles = ["bg-white -rotate-1", "bg-sun-soft rotate-1"];

export default function BoardCard({ notes, people, me, onAdd, onRemove }: Props) {
  return (
    <section className="card flex flex-col bg-pink">
      <CardTitle>Family board</CardTitle>
      {notes.length === 0 && <p className="font-bold">No notes yet.</p>}
      {/* Padding keeps the tilted corners inside the scrolling area. */}
      <ul className="max-h-80 space-y-3 overflow-y-auto p-1">
        {notes.map((note, i) => (
          <li key={note.id} className={`flex items-start gap-2 rounded-2xl border-2 border-ink p-4 ${styles[i % styles.length]}`}>
            <div className="min-w-0 flex-1">
              <p className="font-bold break-words whitespace-pre-line">{note.text}</p>
              <p className="mt-1 text-xs font-extrabold text-muted">— {people.find((p) => p.id === note.createdBy)?.name}</p>
            </div>
            {canRemove(me, note) && (
              <button type="button" onClick={() => onRemove(note)} aria-label={`Remove note: ${note.text}`} className="size-7 shrink-0 cursor-pointer rounded-full text-lg font-extrabold text-muted hover:bg-cream hover:text-ink">
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-4">
        <button type="button" onClick={onAdd} className="cursor-pointer rounded-full border-2 border-ink bg-white px-4 py-1.5 text-sm font-extrabold">
          + Write a note
        </button>
      </div>
    </section>
  );
}
