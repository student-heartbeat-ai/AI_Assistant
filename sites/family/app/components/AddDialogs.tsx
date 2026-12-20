"use client";

import { useEffect, useRef } from "react";
import { addChore, addPlan, postNote } from "@/lib/board/actions";
import { canActForOthers, type Actor } from "@/lib/board/rules";
import type { FamilyPerson } from "../data";
import { Field, input, Message, primary, secondary, useForm } from "./forms";

type Props = { people: FamilyPerson[]; me: Actor; today: string; onClose: () => void };

/** A native dialog: it traps focus and closes with Escape. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="card m-auto w-[min(92vw,28rem)] bg-white text-ink backdrop:bg-ink/50">
      <h2 className="mb-4 font-display text-2xl font-semibold">{title}</h2>
      {children}
    </dialog>
  );
}

export function Buttons({ pending, label, onClose }: { pending: boolean; label: string; onClose: () => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      <button type="submit" disabled={pending} className={primary}>
        {label}
      </button>
      <button type="button" onClick={onClose} className={secondary}>
        Cancel
      </button>
    </div>
  );
}

export function PlanDialog({ people, me, today, onClose }: Props) {
  const { state, pending, props } = useForm(addPlan);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title="Add a plan" onClose={onClose}>
      <form {...props} className="space-y-4">
        <Field label="What is it?" name="title" maxLength={80} autoComplete="off" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" name="date" type="date" defaultValue={today} min={today} />
          <Field label="Time" name="time" type="time" />
        </div>
        {canActForOthers(me) ? (
          <fieldset>
            <legend className="mb-1 font-extrabold">Who is it for?</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2 font-bold">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="everyone" className="size-5 accent-ink" /> Everyone
              </label>
              {people.map((p) => (
                <label key={p.id} className="flex items-center gap-2">
                  <input type="checkbox" name="people" value={p.id} defaultChecked={p.id === me.id} className="size-5 accent-ink" /> {p.name}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <input type="hidden" name="people" value={me.id} />
        )}
        <Message state={state} />
        <Buttons pending={pending} label="Add plan" onClose={onClose} />
      </form>
    </Dialog>
  );
}

export function ChoreDialog({ people, me, today, onClose }: Props) {
  const { state, pending, props } = useForm(addChore);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title="Add a chore" onClose={onClose}>
      <form {...props} className="space-y-4">
        <input type="hidden" name="date" value={today} />
        <Field label="What needs doing?" name="title" maxLength={80} autoComplete="off" />
        {canActForOthers(me) && (
          <label className="block">
            <span className="mb-1 block font-extrabold">Whose chore?</span>
            <select name="userId" defaultValue={me.id} className={input}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="mb-1 block font-extrabold">How often?</span>
          <select name="daily" defaultValue="false" className={input}>
            <option value="false">Today only</option>
            <option value="true">Every day</option>
          </select>
        </label>
        <Message state={state} />
        <Buttons pending={pending} label="Add chore" onClose={onClose} />
      </form>
    </Dialog>
  );
}

export function NoteDialog({ onClose }: { onClose: () => void }) {
  const { state, pending, props } = useForm(postNote);
  useEffect(() => {
    if (state.ok) onClose();
  }, [state, onClose]);

  return (
    <Dialog title="Send a family note" onClose={onClose}>
      <form {...props} className="space-y-4">
        <label className="block">
          <span className="mb-1 block font-extrabold">Your note</span>
          <textarea name="text" required maxLength={200} rows={4} className={input} />
          <span className="mt-1 block text-sm text-muted">Everyone in the family sees it for 7 days.</span>
        </label>
        <Message state={state} />
        <Buttons pending={pending} label="Post note" onClose={onClose} />
      </form>
    </Dialog>
  );
}
