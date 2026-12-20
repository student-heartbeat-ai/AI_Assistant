"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { addPerson, changePassword, resetPassword, setActive, signIn, updatePerson, type State } from "@/lib/auth/actions";
import { ALL_BRANCHES, ROLE_NAMES, type Role } from "@/lib/auth/roles";
import type { Branch } from "@/lib/branches/store";

export const input = "w-full rounded-lg border border-line bg-white px-3.5 py-2.5";
export const primary = "cursor-pointer rounded-lg bg-accent px-5 py-2.5 font-bold shadow-xs disabled:opacity-60";
export const secondary = "cursor-pointer rounded-lg border border-line bg-white px-4 py-2.5 font-bold disabled:opacity-60";

/** For telling a repeated send apart. randomUUID only exists on secure pages, and a till may be opened over the local network. */
export const newToken = () =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

/** Keeps what was typed when there is an error, and clears the form on success. */
export function useForm<S extends State>(action: (state: S, form: FormData) => Promise<S>, clearOnSuccess = true) {
  const [state, run, pending] = useActionState<S, FormData>(action, {} as Awaited<S>);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && clearOnSuccess) ref.current?.reset();
  }, [state, clearOnSuccess]);
  const props = {
    ref,
    action: run,
    onSubmit(event: React.FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => run(data));
    },
  };
  return { state, pending, props };
}

export function Field({ label, hint, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input className={input} required {...rest} />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Select({ label, name, options, defaultValue }: { label: string; name: string; options: [string, string][]; defaultValue?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <select name={name} defaultValue={defaultValue} className={input}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Message({ state, done }: { state: State & { note?: string }; done?: string }) {
  return (
    <p role="status" aria-live="polite" className={`text-sm font-bold empty:hidden ${state.error ? "text-danger" : "text-good"}`}>
      {state.error ?? (state.ok ? (state.note ?? done) : "")}
    </p>
  );
}

const roleOptions = (roles: readonly Role[]) => roles.map((r): [string, string] => [r, ROLE_NAMES[r]]);
/** Every branch, then the open ones, plus a closed one the account is still on. */
const branchOptions = (branches: Branch[], current?: string): [string, string][] => [
  [ALL_BRANCHES, "All branches"],
  ...branches.filter((b) => b.active || b.id === current).map((b): [string, string] => [b.id, b.active ? b.name : `${b.name} (closed)`]),
];
const asTyped = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

export function SignInForm() {
  const { state, pending, props } = useForm(signIn);
  return (
    <form {...props} className="space-y-4">
      <Field label="Username" name="username" autoComplete="username" maxLength={30} {...asTyped} />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <Message state={state} />
      <button type="submit" disabled={pending} className={`${primary} w-full`}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function PasswordForm({ temporary }: { temporary: boolean }) {
  const { state, pending, props } = useForm(changePassword);
  return (
    <form {...props} className="space-y-4">
      <Field label={temporary ? "Temporary password" : "Current password"} name="current" type="password" autoComplete="current-password" />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters. A short sentence is easy to remember." />
      <Message state={state} done="Password changed." />
      <button type="submit" disabled={pending} className={primary}>
        Save new password
      </button>
    </form>
  );
}

export function AddPersonForm({ roles, branches }: { roles: readonly Role[]; branches: Branch[] }) {
  const { state, pending, props } = useForm(addPerson);
  return (
    <form {...props} autoComplete="off" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" maxLength={60} />
        <Field label="Username" name="username" minLength={3} maxLength={30} pattern="[A-Za-z0-9._\-]{3,30}" hint="What they type to sign in." {...asTyped} />
        <Select label="Role" name="role" options={roleOptions(roles)} defaultValue="staff" />
        <Select label="Branch" name="branch" options={branchOptions(branches)} />
        <Field label="Temporary password" name="password" minLength={12} autoComplete="off" hint="At least 12 characters. They change it the first time." {...asTyped} />
      </div>
      <Message state={state} done="User added. Give them the username and temporary password." />
      <button type="submit" disabled={pending} className={primary}>
        Add user
      </button>
    </form>
  );
}

type Person = { id: string; name: string; role: Role; branch: string; active: boolean };

export function EditPersonForm({ person, roles, branches }: { person: Person; roles: readonly Role[]; branches: Branch[] }) {
  // A successful save keeps the new values, so the form is not cleared.
  const { state, pending, props } = useForm(updatePerson, false);
  return (
    <form {...props} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={person.id} />
      <div className="min-w-40 flex-1">
        <Field label="Full name" name="name" defaultValue={person.name} maxLength={60} />
      </div>
      <Select label="Role" name="role" options={roleOptions(roles)} defaultValue={person.role} />
      <Select label="Branch" name="branch" options={branchOptions(branches, person.branch)} defaultValue={person.branch} />
      <button type="submit" disabled={pending} className={secondary}>
        Save
      </button>
      <div className="w-full empty:hidden">
        <Message state={state} done="Saved." />
      </div>
    </form>
  );
}

export function ResetPasswordForm({ id }: { id: string }) {
  const { state, pending, props } = useForm(resetPassword);
  return (
    <form {...props} autoComplete="off" className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="min-w-40 flex-1">
        <Field label="New temporary password" name="password" minLength={12} autoComplete="off" {...asTyped} />
      </div>
      <button type="submit" disabled={pending} className={secondary}>
        Reset password
      </button>
      <div className="w-full empty:hidden">
        <Message state={state} done="Password reset. Give them the new one." />
      </div>
    </form>
  );
}

export function ActiveForm({ id, active }: { id: string; active: boolean }) {
  const { state, pending, props } = useForm(setActive, false);
  return (
    <form {...props}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Turn off sign-in" : "Turn sign-in back on"}
      </button>
      <Message state={state} />
    </form>
  );
}
