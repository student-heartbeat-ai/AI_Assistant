import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import AuthShell from "../../../../components/auth/AuthShell";
import { LocalTime } from "../../../../components/meetings/client";
import JoinForm from "../../../../components/meetings/JoinForm";
import { getDictionary } from "@/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { LANGUAGES, localize, toLang, type Lang } from "@/lib/i18n";
import { statusNow } from "@/lib/meetings/shared";
import { findMeeting } from "@/lib/meetings/store";

// The id in the address is only known when someone asks for the page.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[lang]/meetings/[id]/join">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).meetings.joinTitle, robots: { index: false } };
}

// Open to anyone with the link: only the title and time are shown.
async function Join({ lang, params }: { lang: Lang; params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const t = getDictionary(lang).meetings;
  const meeting = await findMeeting(id);
  const notice = "mt-6 rounded-xl bg-rose px-4 py-3 font-bold text-berry";

  if (!meeting) return <p role="alert" className={notice}>{t.joinErrors.invalid}</p>;

  const user = await getCurrentUser();
  const locale = LANGUAGES.find((l) => l.code === lang)!.tag;
  const status = statusNow(meeting);

  return (
    <>
      <h1 className="font-heading text-4xl font-medium">
        <bdi>{meeting.title}</bdi>
      </h1>
      <p className="mt-2 text-muted">
        <LocalTime iso={meeting.startsAt} locale={locale} /> · <bdi>{meeting.duration} {t.minutes}</bdi>
      </p>
      {status === "cancelled" ? (
        <p role="alert" className={notice}>{t.joinErrors.cancelled}</p>
      ) : (
        <>
          {/* It may still be running late, so the form stays. */}
          {status === "ended" && <p className="mt-6 rounded-xl bg-sun px-4 py-3 font-bold">{t.pastTime}</p>}
          <JoinForm id={meeting.id} path={localize(lang, `/meetings/${meeting.id}/join`)} name={user?.name ?? ""} t={t} />
        </>
      )}
    </>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/meetings/[id]/join">) {
  const lang = toLang((await params).lang);
  return (
    <AuthShell lang={lang}>
      <Suspense fallback={<p className="text-muted">{getDictionary(lang).auth.loading}</p>}>
        <Join lang={lang} params={params} />
      </Suspense>
    </AuthShell>
  );
}
