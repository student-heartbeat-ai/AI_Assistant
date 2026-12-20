"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { addMember, changePassword, resetPassword, setActive, signIn, updateMember, type State } from "@/lib/auth/actions";

export const input = "w-full rounded-2xl border-2 border-ink bg-cream px-4 py-2.5";
export const primary = "cursor-pointer rounded-full border-2 border-ink bg-coral px-6 py-2.5 font-extrabold shadow-[2px_3px_0_var(--color-ink)] disabled:opacity-60";
export const secondary = "cursor-pointer rounded-full border-2 border-ink bg-white px-5 py-2 font-extrabold disabled:opacity-60";

/** Keeps what was typed when there is an error, and clears the form on success. */
export function useForm(action: (state: State, form: FormData) => Promise<State>) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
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
      <span className="mb-1 block font-extrabold">{label}</span>
      <input className={input} required {...rest} />
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function Message({ state, done }: { state: State; done?: string }) {
  return (
    <p role="status" aria-live="polite" className={`font-extrabold empty:hidden ${state.error ? "text-[#b42318]" : "text-[#0f766e]"}`}>
      {state.error ?? (state.ok ? done : "")}
    </p>
  );
}

function RoleSelect({ defaultValue = "child" }: { defaultValue?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block font-extrabold">Adult or child</span>
      <select name="role" defaultValue={defaultValue} className={input}>
        <option value="adult">Adult</option>
        <option value="child">Child</option>
      </select>
    </label>
  );
}

const noCorrect = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

export function SignInForm() {
  const { state, pending, props } = useForm(signIn);
  return (
    <form {...props} className="space-y-4">
      <Field label="Username" name="username" autoComplete="username" maxLength={30} {...noCorrect} />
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

export function AddMemberForm() {
  const { state, pending, props } = useForm(addMember);
  return (
    <form {...props} autoComplete="off" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" maxLength={40} />
        <Field label="Username" name="username" minLength={3} maxLength={30} pattern="[A-Za-z0-9._\-]{3,30}" {...noCorrect} hint="What they type to sign in." />
        <RoleSelect />
        <Field label="Temporary password" name="password" minLength={12} autoComplete="off" {...noCorrect} hint="At least 12 characters. They change it the first time." />
      </div>
      <Message state={state} done="Added to the family." />
      <button type="submit" disabled={pending} className={primary}>
        + Add family member
      </button>
    </form>
  );
}

export function EditMemberForm({ id, name, role }: { id: string; name: string; role: string }) {
  const { state, pending, props } = useForm(updateMember);
  // A successful save keeps the new values, so no reset here.
  return (
    <form action={props.action} onSubmit={props.onSubmit} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="min-w-40 flex-1">
        <Field label="Name" name="name" defaultValue={name} maxLength={40} />
      </div>
      <RoleSelect defaultValue={role} />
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
        <Field label="New temporary password" name="password" minLength={12} autoComplete="off" {...noCorrect} />
      </div>
      <button type="submit" disabled={pending} className={secondary}>
        Reset password
      </button>
      <div className="w-full empty:hidden">
        <Message state={state} done="Password reset. Tell them the new one." />
      </div>
    </form>
  );
}

export function ActiveForm({ id, active }: { id: string; active: boolean }) {
  const { state, pending, props } = useForm(setActive);
  return (
    <form action={props.action} onSubmit={props.onSubmit}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <button type="submit" disabled={pending} className={secondary}>
        {active ? "Turn off sign-in" : "Turn sign-in back on"}
      </button>
      <Message state={state} />
    </form>
  );
}
