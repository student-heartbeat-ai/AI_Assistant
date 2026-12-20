"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { addCash, addExpense, closeDay, payBill, removeCash, removeExpense, reopenDay, reversePayment, type State } from "@/lib/accounting/actions";
import { METHOD_NAMES, METHODS, movementTotal, WAGES } from "@/lib/accounting/rules";
import type { Movements } from "@/lib/accounting/store";
import { formatCost } from "@/lib/format";
import { Field, input, Message, newToken, primary, secondary, Select, useForm } from "./forms";

type Action = (state: State, form: FormData) => Promise<State>;

/**
 * A form whose repeat sends are told apart: the same token is used until
 * something is changed or it succeeds. `saved` counts successes, and is used as
 * a key to empty the fields that should start again.
 */
function useOnce(action: Action) {
  const token = useRef<string | null>(null);
  const [saved, setSaved] = useState(0);
  const [state, run, pending] = useActionState<State, FormData>(async (previous, data) => {
    const result = await action(previous, data);
    if (result.ok) {
      token.current = null;
      setSaved((n) => n + 1);
    }
    return result;
  }, {});
  const props = {
    autoComplete: "off",
    onChange: () => {
      token.current = null;
    },
    onSubmit(event: React.FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      data.set("token", (token.current ??= newToken()));
      startTransition(() => run(data));
    },
  };
  return { state, pending, saved, props };
}

const paidOptions = METHODS.map((m): [string, string] => [m, METHOD_NAMES[m]]);

/** `general` allows an expense for the whole business. */
export function ExpenseForm({ branches, general, categories, today }: { branches: { id: string; name: string }[]; general: boolean; categories: string[]; today: string }) {
  const { state, pending, saved, props } = useOnce(addExpense);
  const [branch, setBranch] = useState(branches[0]?.id ?? "");
  const [category, setCategory] = useState(categories[0]);
  const [method, setMethod] = useState("cash");
  // Cash comes out of a branch's drawer, so the whole business cannot pay in cash.
  const methods = branch ? paidOptions : paidOptions.filter(([value]) => value !== "cash");
  const chosen = method === "cash" && !branch ? "bank" : method;

  return (
    <form {...props} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Branch</span>
          <select name="branch" value={branch} onChange={(e) => setBranch(e.target.value)} className={input}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            {general && <option value="">Whole business</option>}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">What for</span>
          <select name="category" value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <Field key={`amount${saved}`} label="Amount" name="amount" type="number" inputMode="decimal" min={0.01} step={0.01} />
        <Field label="Date" name="date" type="date" defaultValue={today} max={today} hint="The month it counts in." />
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Paid how</span>
          <select name="method" value={chosen} onChange={(e) => setMethod(e.target.value)} className={input}>
            {methods.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
            <option value="later">Not paid yet (a bill)</option>
          </select>
        </label>
        {chosen === "later" && <Field label="Due date (optional)" name="dueDate" type="date" required={false} />}
        <Field key={`payee${saved}`} label={category === WAGES ? "Paid to" : "Paid to (optional)"} name="payee" required={category === WAGES} maxLength={80} />
        <Field key={`note${saved}`} label="Note (optional)" name="note" required={false} maxLength={120} placeholder={category === WAGES ? "e.g. advance" : ""} />
      </div>
      <Message state={state} />
      <button type="submit" disabled={pending} className={primary}>
        Save expense
      </button>
    </form>
  );
}

export function CashForm({ branch }: { branch: string }) {
  const { state, pending, saved, props } = useOnce(addCash);
  return (
    <form {...props} className="space-y-3">
      <input type="hidden" name="branch" value={branch} />
      <div key={saved} className="grid gap-3 sm:grid-cols-[1fr_1fr_2fr]">
        <Select label="Cash was" name="kind" options={[["in", "Put into the drawer"], ["out", "Taken out"]]} />
        <Field label="Amount" name="amount" type="number" inputMode="decimal" min={0.01} step={0.01} />
        <Field label="What for" name="note" maxLength={120} placeholder="e.g. owner took cash to the bank" />
      </div>
      <Message state={state} />
      <button type="submit" disabled={pending} className={secondary}>
        Save
      </button>
    </form>
  );
}

/** `first` also asks what the drawer started with. */
export function CountForm({ branch, movements, opening }: { branch: string; movements: Movements; opening: number | null }) {
  const [started, setStarted] = useState("");
  const [counted, setCounted] = useState("");
  const { state, pending, saved, props } = useOnce(async (previous, data) => {
    const result = await closeDay(previous, data);
    // The next count starts empty.
    if (result.ok) {
      setStarted("");
      setCounted("");
    }
    return result;
  });
  const first = opening === null;
  const moved = movementTotal(movements);
  const expected = (opening ?? (Number(started) || 0)) + moved;
  const difference = Math.round((Number(counted) - expected) * 100) / 100;
  const ready = counted !== "" && (!first || started !== "");

  return (
    <form {...props} className="space-y-3">
      <input type="hidden" name="branch" value={branch} />
      <input type="hidden" name="seen" value={moved} />
      <div className="grid gap-3 sm:grid-cols-2">
        {first && <Field label="Cash it started the day with" name="opening" type="number" inputMode="decimal" min={0} step={0.01} value={started} onChange={(e) => setStarted(e.target.value)} />}
        <Field label="Cash you counted" name="counted" type="number" inputMode="decimal" min={0} step={0.01} value={counted} onChange={(e) => setCounted(e.target.value)} />
        <Field key={saved} label="Note (optional)" name="note" required={false} maxLength={120} />
      </div>
      <p className="font-bold">
        Should be there {formatCost(expected)}
        {ready && (
          <span className={difference === 0 ? "text-good" : "text-danger"}>
            {" "}
            • {difference === 0 ? "matches" : `${formatCost(Math.abs(difference))} ${difference < 0 ? "short" : "over"}`}
          </span>
        )}
      </p>
      <Message state={state} />
      <button type="submit" disabled={pending} className={primary}>
        Save count
      </button>
    </form>
  );
}

const link = "cursor-pointer text-sm font-bold underline underline-offset-2 disabled:opacity-60";

/** A small "undo" that asks first. */
function Undo({ action, id, label, question }: { action: Action; id: string; label: string; question: string }) {
  const { state, pending, props } = useForm(action, false);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        if (!window.confirm(question)) return e.preventDefault();
        props.onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={link}>
        {label}
      </button>
      <Message state={state} />
    </form>
  );
}

export const RemoveExpense = ({ id, what }: { id: string; what: string }) => <Undo action={removeExpense} id={id} label="Remove" question={`Remove ${what}? It stays on record as removed.`} />;

export const RemoveCash = ({ id, what }: { id: string; what: string }) => <Undo action={removeCash} id={id} label="Remove" question={`Remove ${what}? It stays on record as removed.`} />;

export const ReopenDay = ({ id }: { id: string }) => <Undo action={reopenDay} id={id} label="Reopen" question="Reopen this count so the drawer can be counted again?" />;

export const UndoPayment = ({ id, what }: { id: string; what: string }) => <Undo action={reversePayment} id={id} label="Undo" question={`Undo the payment of ${what}? The amount becomes owed again.`} />;

export function PayBillForm({ id, cash }: { id: string; cash: boolean }) {
  const { state, pending, props } = useForm(payBill, false);
  return (
    <form {...props} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <Select label="Paid by" name="method" options={cash ? paidOptions : paidOptions.filter(([value]) => value !== "cash")} />
      <button type="submit" disabled={pending} className={secondary}>
        Mark paid
      </button>
      <Message state={state} />
    </form>
  );
}
