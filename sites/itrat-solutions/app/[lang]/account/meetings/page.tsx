import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import AuthShell from "../../../components/auth/AuthShell";
import { LocalTime } from "../../../components/meetings/client";
import { Invite, JoinLink, MeetingForm } from "../../../components/meetings/Manage";
import { getDictionary } from "@/dictionaries";
import { canManageMeetings } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { LANGUAGES, localize, toLang, type Lang } from "@/lib/i18n";
import { withStatus } from "@/lib/meetings/status";
import { allMeetings, meetingsFor, readPasscodes } from "@/lib/meetings/store";
import { listZoomMeetings, ZoomError } from "@/lib/zoom";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/meetings">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).meetings.metaTitle, robots: { index: false } };
}

async function Meetings({ lang }: { lang: Lang }) {
  const user = await getCurrentUser();
  if (!user) redirect(localize(lang, "/login"));
  if (user.mustChangePassword) redirect(localize(lang, "/account"));

  const t = getDictionary(lang).meetings;
  const locale = LANGUAGES.find((l) => l.code === lang)!.tag;
  const manager = canManageMeetings(user.role);
  const meetings = await withStatus(manager ? await allMeetings() : await meetingsFor(user.id));

  // Passcodes are read only for those who may manage meetings.
  const passcodes = manager ? await readPasscodes(meetings.map((m) => m.id)) : null;

  // For managers: say if Zoom is not connected, or a coming meeting was removed there.
  let inZoom: Set<string> | null = null;
  let problem = "";
  if (manager) {
    try {
      inZoom = new Set((await listZoomMeetings()).map((m) => String(m.id)));
    } catch (err) {
      console.error("[Meetings]", err instanceof Error ? err.message : err);
      problem = t.errors[err instanceof ZoomError ? err.problem : "server"];
    }
  }

  return (
    <>
      <Link href={localize(lang, "/account")} className="text-sm font-bold underline">
        {t.back}
      </Link>
      <h1 className="mt-4 font-heading text-4xl font-medium">{manager ? t.meetings : t.mine}</h1>
      {problem && <p role="alert" className="mt-4 rounded-xl bg-rose px-4 py-3 font-bold text-berry">{problem}</p>}

      {manager && (
        <section className="mt-8">
          <h2 className="mb-4 font-heading text-3xl font-semibold">{t.newMeeting}</h2>
          <MeetingForm lang={lang} requestId={randomUUID()} t={t} />
        </section>
      )}

      <section className="mt-12">
        {meetings.length === 0 ? (
          <p className="text-muted">{manager ? t.none : t.noneMine}</p>
        ) : (
          <ul className="space-y-3">
            {meetings.map((m) => (
              <li key={m.id} className="rounded-[20px] border border-line bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="min-w-0 font-heading text-2xl font-semibold">
                    <bdi>{m.title}</bdi>
                  </h2>
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${m.status === "live" ? "bg-sun" : "bg-blush"}`}>
                    {t.status[m.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  <LocalTime iso={m.startsAt} locale={locale} /> · <bdi>{m.duration} {t.minutes}</bdi>
                </p>
                {inZoom && m.status === "upcoming" && !inZoom.has(m.zoomId) && (
                  <p className="mt-2 text-sm font-bold text-berry">{t.errors.gone}</p>
                )}
                {m.status !== "cancelled" && (
                  <div className="mt-3 space-y-3">
                    <JoinLink lang={lang} id={m.id} t={t} />
                    {passcodes &&
                      (passcodes.get(m.id) ? (
                        <Invite lang={lang} id={m.id} title={m.title} passcode={passcodes.get(m.id)!} t={t} />
                      ) : (
                        <p className="text-sm font-bold text-berry">{t.notKept}</p>
                      ))}
                    <p>
                      {manager ? (
                        <Link href={localize(lang, `/account/meetings/${m.id}`)} className="inline-block rounded-full bg-royal px-5 py-2 font-bold text-white hover:bg-night">
                          {t.manageOne}
                        </Link>
                      ) : (
                        <Link href={localize(lang, `/meetings/${m.id}/join`)} className="inline-block rounded-full bg-pink px-5 py-2 font-bold text-white hover:bg-berry">
                          {t.join}
                        </Link>
                      )}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/account/meetings">) {
  const lang = toLang((await params).lang);
  return (
    <AuthShell lang={lang}>
      <Suspense fallback={<p className="text-muted">{getDictionary(lang).auth.loading}</p>}>
        <Meetings lang={lang} />
      </Suspense>
    </AuthShell>
  );
}
