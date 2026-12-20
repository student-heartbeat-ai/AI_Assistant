"use client";

// Forms for admins and the master. The server checks the role again for each.

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { Dictionary } from "@/dictionaries";
import type { User } from "@/lib/auth/store";
import { localize, type Lang } from "@/lib/i18n";
import {
  cancelMeeting,
  createMeeting,
  saveMembers,
  setPasscode,
  startMeeting,
  updateMeeting,
  type MeetingState,
} from "@/lib/meetings/actions";
import {
  MAX_DESCRIPTION,
  MAX_DURATION,
  MAX_PASSCODE,
  MAX_TITLE,
  MIN_DURATION,
  MIN_PASSCODE,
  type Meeting,
} from "@/lib/meetings/shared";
import { CopyButton, useInBrowser, useRoom } from "./client";

type T = Dictionary["meetings"];

const input = "mt-1 w-full rounded-xl border border-petal bg-white px-4 py-2.5 text-ink";
const button = "cursor-pointer rounded-full bg-pink px-6 py-2.5 font-bold text-white hover:bg-berry disabled:opacity-60";
const small = "cursor-pointer rounded-full border border-petal px-3 py-1.5 text-sm font-bold hover:bg-rose disabled:opacity-60";

/** An action submitted without React emptying the form afterwards. */
function useForm(run: (state: MeetingState, form: FormData) => Promise<MeetingState>) {
  const [state, action, pending] = useActionState(run, {} as MeetingState);
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(data));
  };
  return { state, onSubmit, pending };
}

function Message({ state, t, done }: { state: MeetingState; t: T; done?: string }) {
  return (
    <>
      {state.error && <p role="alert" className="mt-3 rounded-xl bg-rose px-4 py-2 font-bold text-berry">{t.errors[state.error]}</p>}
      {state.ok && done && <p role="status" className="mt-3 rounded-xl bg-blush px-4 py-2 font-bold">{done}</p>}
      {state.ok && state.overlap && <p role="status" className="mt-3 rounded-xl bg-sun px-4 py-2 font-bold">{t.overlap}</p>}
    </>
  );
}

const joinUrl = (lang: Lang, id: string) => window.location.origin + localize(lang, `/meetings/${id}/join`);

/** The join link with a copy button. */
export function JoinLink({ lang, id, t }: { lang: Lang; id: string; t: T }) {
  const local = useInBrowser();
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      <bdi dir="ltr" className="break-all">
        {local ? joinUrl(lang, id) : localize(lang, `/meetings/${id}/join`)}
      </bdi>
      <CopyButton text={() => joinUrl(lang, id)} label={t.copyLink} copied={t.copied} />
    </p>
  );
}

/** The passcode with what an admin sends to guests. */
export function Invite({ lang, id, title, passcode, t }: { lang: Lang; id: string; title: string; passcode: string; t: T }) {
  return (
    <div className="mt-4 space-y-2 rounded-[20px] border-2 border-royal bg-white p-5">
      <p className="font-bold">
        {t.passcode}: <bdi dir="ltr" className="select-all font-mono text-lg">{passcode}</bdi>
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={() => passcode} label={t.copyPasscode} copied={t.copied} />
        <CopyButton
          text={() => `${title}\n${joinUrl(lang, id)}\n${t.passcode}: ${passcode}`}
          label={t.copyInvite}
          copied={t.copied}
        />
      </div>
    </div>
  );
}

// datetime-local speaks the browser's own time zone; the server gets UTC.
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function MeetingForm({ lang, meeting, requestId, t }: { lang: Lang; meeting?: Meeting; requestId?: string; t: T }) {
  const { state, onSubmit, pending } = useForm(meeting ? updateMeeting : createMeeting);
  const ref = useRef<HTMLFormElement>(null);
  const local = useInBrowser();

  useEffect(() => {
    if (!meeting && state.ok) ref.current?.reset();
  }, [meeting, state]);

  return (
    <>
      <form
        ref={ref}
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          const fields = event.currentTarget.elements;
          const when = (fields.namedItem("when") as HTMLInputElement).value;
          (fields.namedItem("startsAt") as HTMLInputElement).value = when ? new Date(when).toISOString() : "";
          onSubmit(event);
        }}
      >
        {meeting && <input type="hidden" name="id" value={meeting.id} />}
        {requestId && <input type="hidden" name="requestId" value={requestId} />}
        <input type="hidden" name="startsAt" />
        <label className="block text-sm font-bold sm:col-span-2">
          {t.title}
          <input name="title" required maxLength={MAX_TITLE} defaultValue={meeting?.title} dir="auto" className={input} />
        </label>
        <label className="block text-sm font-bold">
          {t.dateTime}
          <input
            key={String(local)}
            name="when"
            type="datetime-local"
            required
            dir="ltr"
            defaultValue={local && meeting ? toLocal(meeting.startsAt) : ""}
            className={input}
          />
        </label>
        <label className="block text-sm font-bold">
          {t.duration}
          <input name="duration" type="number" required min={MIN_DURATION} max={MAX_DURATION} defaultValue={meeting?.duration ?? 40} dir="ltr" className={input} />
        </label>
        <label className="block text-sm font-bold sm:col-span-2">
          {t.description}
          <textarea name="description" rows={3} maxLength={MAX_DESCRIPTION} defaultValue={meeting?.description} dir="auto" className={input} />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={pending} className={button}>
            {meeting ? t.save : t.create}
          </button>
          <Message state={state} t={t} done={meeting ? t.saved : t.created} />
        </div>
      </form>
      {state.passcode && state.id && (
        <>
          <Invite lang={lang} id={state.id} title={t.invite} passcode={state.passcode} t={t} />
          <p className="mt-3">
            <a href={localize(lang, `/account/meetings/${state.id}`)} className="font-bold underline">
              {t.addMembers}
            </a>
          </p>
        </>
      )}
    </>
  );
}

export function StartButton({ lang, id, t }: { lang: Lang; id: string; t: T }) {
  const { state, onSubmit, pending } = useForm(startMeeting);
  useRoom(state.ticket, localize(lang, `/account/meetings/${id}`), t.room);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending || Boolean(state.ticket)} className={button}>
        {t.start}
      </button>
      <Message state={state} t={t} />
    </form>
  );
}

export function PasscodeForm({ meeting, t }: { meeting: Meeting; t: T }) {
  const { state, onSubmit, pending } = useForm(setPasscode);
  return (
    <>
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={meeting.id} />
        <label className="block text-sm font-bold">
          {t.newPasscode}
          <input name="passcode" minLength={MIN_PASSCODE} maxLength={MAX_PASSCODE} autoComplete="off" dir="ltr" className={input} />
        </label>
        <button type="submit" name="what" value="set" disabled={pending} className={small}>
          {t.setPasscode}
        </button>
        <button type="submit" name="what" value="generate" disabled={pending} className={small}>
          {t.generate}
        </button>
      </form>
      <Message state={state} t={t} done={t.saved} />
    </>
  );
}

export function MembersForm({ meetingId, people, added, t }: { meetingId: string; people: User[]; added: string[]; t: T }) {
  const { state, onSubmit, pending } = useForm(saveMembers);
  if (!people.length) return <p className="text-muted">{t.noPeople}</p>;
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={meetingId} />
      <ul className="max-h-72 space-y-1 overflow-auto rounded-[20px] border border-line bg-white p-4">
        {people.map((person) => (
          <li key={person.id}>
            <label className="flex items-center gap-3 py-1">
              <input type="checkbox" name="member" value={person.id} defaultChecked={added.includes(person.id)} />
              <span className="min-w-0">
                <bdi className="font-bold">{person.name}</bdi> <bdi className="break-all text-sm text-muted">{person.email}</bdi>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button type="submit" disabled={pending} className={`${button} mt-4`}>
        {t.saveMembers}
      </button>
      <Message state={state} t={t} done={t.saved} />
    </form>
  );
}

export function CancelForm({ meetingId, t }: { meetingId: string; t: T }) {
  const { state, onSubmit, pending } = useForm(cancelMeeting);
  return (
    <form
      onSubmit={(event) => {
        if (!window.confirm(t.confirmCancel)) return event.preventDefault();
        onSubmit(event);
      }}
    >
      <input type="hidden" name="id" value={meetingId} />
      <button type="submit" disabled={pending} className="cursor-pointer rounded-full border-2 border-berry px-5 py-2 font-bold text-berry hover:bg-rose disabled:opacity-60">
        {t.cancelMeeting}
      </button>
      <Message state={state} t={t} />
    </form>
  );
}
