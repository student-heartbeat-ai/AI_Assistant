"use client";

import { useActionState } from "react";
import type { Dictionary } from "@/dictionaries";
import { changePassword, createUser, resetPassword, setActive, signIn, type State } from "@/lib/auth/actions";
import type { Role } from "@/lib/auth/roles";
import type { User } from "@/lib/auth/store";

type T = Dictionary["auth"];

const input = "mt-1 w-full rounded-xl border border-petal bg-white px-4 py-2.5 text-ink";
const button = "cursor-pointer rounded-full bg-pink px-6 py-2.5 font-bold text-white hover:bg-berry disabled:opacity-60";
const small = "cursor-pointer rounded-full border border-petal px-3 py-1.5 text-sm font-bold hover:bg-rose disabled:opacity-60";

function Message({ state, t, done }: { state: State; t: T; done?: string }) {
  if (state.error) return <p role="alert" className="mt-3 rounded-xl bg-rose px-4 py-2 font-bold text-berry">{t.errors[state.error]}</p>;
  if (state.ok && done) return <p role="status" className="mt-3 rounded-xl bg-blush px-4 py-2 font-bold">{done}</p>;
  return null;
}

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm font-bold">
      {label}
      {/* Emails and passwords read left to right in every language. */}
      <input {...props} required dir={props.type === "text" ? "auto" : "ltr"} className={input} />
    </label>
  );
}

export function LoginForm({ lang, t }: { lang: string; t: T }) {
  const [state, action, pending] = useActionState(signIn, {} as State);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <Field label={t.email} name="email" type="email" autoComplete="username" />
      <Field label={t.password} name="password" type="password" autoComplete="current-password" />
      <button type="submit" disabled={pending} className={`${button} w-full`}>
        {t.signIn}
      </button>
      <Message state={state} t={t} />
    </form>
  );
}

export function PasswordForm({ t }: { t: T }) {
  const [state, action, pending] = useActionState(changePassword, {} as State);
  return (
    <form action={action} className="space-y-4">
      <Field label={t.currentPassword} name="current" type="password" autoComplete="current-password" />
      <Field label={t.newPassword} name="password" type="password" autoComplete="new-password" minLength={12} />
      <button type="submit" disabled={pending} className={button}>
        {t.changePassword}
      </button>
      <Message state={state} t={t} done={t.passwordChanged} />
    </form>
  );
}

export function AddUserForm({ roles, t }: { roles: readonly Role[]; t: T }) {
  const [state, action, pending] = useActionState(createUser, {} as State);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label={t.name} name="name" type="text" autoComplete="off" maxLength={100} />
      <Field label={t.email} name="email" type="email" autoComplete="off" />
      <label className="block text-sm font-bold">
        {t.role}
        <select name="role" defaultValue={roles[roles.length - 1]} className={input}>
          {roles.map((role) => (
            <option key={role} value={role}>
              {t.roles[role]}
            </option>
          ))}
        </select>
      </label>
      <Field label={t.temporaryPassword} name="password" type="password" autoComplete="new-password" minLength={12} />
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className={button}>
          {t.addUser}
        </button>
        <Message state={state} t={t} done={t.userAdded} />
      </div>
    </form>
  );
}

export function UserRow({ user, manageable, t }: { user: User; manageable: boolean; t: T }) {
  const [toggled, toggle, toggling] = useActionState(setActive, {} as State);
  const [reset, doReset, resetting] = useActionState(resetPassword, {} as State);
  return (
    <li className="rounded-[20px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">
            <bdi>{user.name}</bdi>
          </p>
          <p className="break-all text-sm text-muted">
            <bdi>{user.email}</bdi>
          </p>
        </div>
        <p className="text-sm">
          <span className="rounded-full bg-blush px-3 py-1 font-bold">{t.roles[user.role]}</span>{" "}
          <span className={user.active ? "text-muted" : "font-bold text-berry"}>{user.active ? t.active : t.disabled}</span>
        </p>
      </div>
      {manageable && (
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <form action={toggle}>
            <input type="hidden" name="id" value={user.id} />
            <input type="hidden" name="active" value={String(!user.active)} />
            <button type="submit" disabled={toggling} className={small}>
              {user.active ? t.disable : t.enable}
            </button>
          </form>
          <details className="min-w-[220px] flex-1">
            <summary className={`${small} inline-block`}>{t.resetPassword}</summary>
            <form action={doReset} className="mt-3 flex flex-wrap items-end gap-3">
              <input type="hidden" name="id" value={user.id} />
              <div className="min-w-[200px] flex-1">
                <Field label={t.temporaryPassword} name="password" type="password" autoComplete="new-password" minLength={12} />
              </div>
              <button type="submit" disabled={resetting} className={small}>
                {t.save}
              </button>
            </form>
          </details>
          <div className="w-full">
            <Message state={toggled} t={t} />
            <Message state={reset} t={t} done={t.passwordReset} />
          </div>
        </div>
      )}
    </li>
  );
}
