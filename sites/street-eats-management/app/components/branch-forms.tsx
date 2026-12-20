"use client";

import { addBranch, renameBranch, setBranchActive } from "@/lib/branches/actions";
import { Field, Message, primary, secondary, useForm } from "./forms";

export function AddBranchForm() {
  const { state, pending, props } = useForm(addBranch);
  return (
    <form {...props} autoComplete="off" className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Field label="Branch name" name="name" maxLength={60} placeholder="e.g. Gulberg, Lahore" />
        </div>
        <button type="submit" disabled={pending} className={primary}>
          Add branch
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function RenameBranchForm({ id, name }: { id: string; name: string }) {
  const { state, pending, props } = useForm(renameBranch, false);
  return (
    <form {...props} autoComplete="off" className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Field label="Name" name="name" defaultValue={name} maxLength={60} />
        </div>
        <button type="submit" disabled={pending} className={secondary}>
          Rename
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function BranchActiveForm({ id, name, active, users }: { id: string; name: string; active: boolean; users: number }) {
  const { state, pending, props } = useForm(setBranchActive, false);
  return (
    <form
      {...props}
      onSubmit={(e) => {
        const assigned = users ? ` ${users} ${users === 1 ? "person is" : "people are"} assigned to it and will have nothing to sell until moved.` : "";
        if (active && !window.confirm(`Close ${name}? It disappears from selling and stock. Its records are kept and it can be reopened.${assigned}`)) return e.preventDefault();
        props.onSubmit(e);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Close branch" : "Reopen branch"}
      </button>
      <Message state={state} />
    </form>
  );
}
