import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import AuthShell from "../../../../components/auth/AuthShell";
import { LocalTime } from "../../../../components/meetings/client";
import { CancelForm, Invite, JoinLink, MeetingForm, MembersForm, PasscodeForm, StartButton } from "../../../../components/meetings/Manage";
import { getDictionary } from "@/dictionaries";
import { canManageMeetings } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { store } from "@/lib/auth/store";
import { LANGUAGES, localize, toLang, type Lang } from "@/lib/i18n";
import { withStatus } from "@/lib/meetings/status";
import { findMeeting, memberIds, readPasscodes, recentAttempts } from "@/lib/meetings/store";

// The id in the address is only known when someone asks for the page.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[lang]/account/meetings/[id]">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).meetings.metaTitle, robots: { index: false } };
}

async function Manage({ lang, params }: { lang: Lang; params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect(localize(lang, "/login"));
  if (user.mustChangePassword || !canManageMeetings(user.role)) redirect(localize(lang, "/account"));

  const found = await findMeeting((await params).id);
  if (!found) notFound();
  const [meeting] = await withStatus([found]);
  const t = getDictionary(lang).meetings;
  const locale = LANGUAGES.find((l) => l.code === lang)!.tag;
  const [users, added, attempts, passcodes] = await Promise.all([
    store().listUsers(),
    memberIds(meeting.id),
    recentAttempts(meeting.id),
    readPasscodes([meeting.id]),
  ]);
  const passcode = passcodes.get(meeting.id);
  const people = users.filter((u) => u.active && (u.role === "user" || u.role === "member"));
  const heading = "mb-4 font-heading text-3xl font-semibold";

  return (
    <>
      <Link href={localize(lang, "/account/meetings")} className="text-sm font-bold underline">
        {t.backToList}
      </Link>
      <h1 className="mt-4 font-heading text-4xl font-medium">
        <bdi>{meeting.title}</bdi>
      </h1>
      <p className="mt-2 text-muted">
        <LocalTime iso={meeting.startsAt} locale={locale} /> · <bdi>{meeting.duration} {t.minutes}</bdi> · <strong>{t.status[meeting.status]}</strong>
      </p>

      {meeting.status !== "cancelled" && (
        <>
          <div className="mt-6 space-y-4">
            <JoinLink lang={lang} id={meeting.id} t={t} />
            <StartButton lang={lang} id={meeting.id} t={t} />
          </div>
          <section className="mt-12">
            <h2 className={heading}>{t.passcode}</h2>
            {passcode ? (
              <div className="mb-5">
                <Invite lang={lang} id={meeting.id} title={meeting.title} passcode={passcode} t={t} />
              </div>
            ) : (
              <p className="mb-4 font-bold text-berry">{t.notKept}</p>
            )}
            <PasscodeForm meeting={meeting} t={t} />
          </section>
          <section className="mt-12">
            <h2 className={heading}>{t.members}</h2>
            <MembersForm meetingId={meeting.id} people={people} added={added} t={t} />
          </section>
          <section className="mt-12">
            <h2 className={heading}>{t.edit}</h2>
            <MeetingForm lang={lang} meeting={meeting} t={t} />
          </section>
          <section className="mt-12">
            <CancelForm meetingId={meeting.id} t={t} />
          </section>
        </>
      )}

      <section className="mt-12">
        <h2 className={heading}>{t.attempts}</h2>
        {attempts.length === 0 ? (
          <p className="text-muted">{t.noAttempts}</p>
        ) : (
          <ul className="divide-y divide-line rounded-[20px] border border-line bg-white px-5 text-sm">
            {attempts.map((a, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <bdi className="font-bold">{a.name}</bdi>
                <span>
                  <LocalTime iso={a.at} locale={locale} /> ·{" "}
                  <span className={a.success ? "" : "font-bold text-berry"}>{a.success ? t.passed : t.failed}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/account/meetings/[id]">) {
  const lang = toLang((await params).lang);
  return (
    <AuthShell lang={lang}>
      <Suspense fallback={<p className="text-muted">{getDictionary(lang).auth.loading}</p>}>
        <Manage lang={lang} params={params} />
      </Suspense>
    </AuthShell>
  );
}
