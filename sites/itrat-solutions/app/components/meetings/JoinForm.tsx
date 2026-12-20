"use client";

import { startTransition, useActionState } from "react";
import type { Dictionary } from "@/dictionaries";
import { joinMeeting, type JoinState } from "@/lib/meetings/actions";
import { MAX_NAME, MAX_PASSCODE } from "@/lib/meetings/shared";
import { useRoom } from "./client";

export default function JoinForm({ id, path, name, t }: { id: string; path: string; name: string; t: Dictionary["meetings"] }) {
  const [state, action, pending] = useActionState(joinMeeting, {} as JoinState);
  useRoom(state.ticket, path, t.room);
  const input = "mt-1 w-full rounded-xl border border-petal bg-white px-4 py-2.5 text-ink";

  return (
    <form
      className="mt-8 max-w-[420px] space-y-4"
      // Submitted this way so a wrong passcode does not empty the form.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm font-bold">
        {t.yourName}
        <input name="name" required maxLength={MAX_NAME} autoComplete="name" defaultValue={name} dir="auto" className={input} />
      </label>
      <label className="block text-sm font-bold">
        {t.passcode}
        <input name="passcode" required maxLength={MAX_PASSCODE} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" className={input} />
      </label>
      <button
        type="submit"
        disabled={pending || Boolean(state.ticket)}
        className="w-full cursor-pointer rounded-full bg-pink px-6 py-2.5 font-bold text-white hover:bg-berry disabled:opacity-60"
      >
        {pending || state.ticket ? t.joining : t.join}
      </button>
      {state.error && (
        <p role="alert" className="rounded-xl bg-rose px-4 py-2 font-bold text-berry">
          {t.joinErrors[state.error]}
        </p>
      )}
    </form>
  );
}
