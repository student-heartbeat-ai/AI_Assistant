import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AuthShell from "../../components/auth/AuthShell";
import { AddUserForm, PasswordForm, UserRow } from "../../components/auth/forms";
import { getDictionary } from "@/dictionaries";
import { signOut } from "@/lib/auth/actions";
import { canEditSlides, canManage, canManageMeetings, MANAGES } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { store } from "@/lib/auth/store";
import { localize, toLang, type Lang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).auth.accountTitle, robots: { index: false } };
}

// What each role sees first. The role comes from the database on every visit.
async function Account({ lang }: { lang: Lang }) {
  const user = await getCurrentUser();
  if (!user) redirect(localize(lang, "/login"));
  const t = getDictionary(lang).auth;
  const manages = MANAGES[user.role];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl font-medium">
            {t.welcome} <bdi>{user.name}</bdi>
          </h1>
          <p className="mt-2 text-sm">
            <span className="rounded-full bg-blush px-3 py-1 font-bold">{t.roles[user.role]}</span>
          </p>
        </div>
        <form action={signOut}>
          <input type="hidden" name="lang" value={lang} />
          <button type="submit" className="cursor-pointer rounded-full border-2 border-pink px-5 py-2 font-bold hover:bg-rose">
            {t.signOut}
          </button>
        </form>
      </div>

      {user.mustChangePassword ? (
        <section className="mt-10 max-w-[420px]">
          <p className="mb-5 rounded-xl bg-sun px-4 py-3 font-bold">{t.mustChange}</p>
          <PasswordForm t={t} />
        </section>
      ) : (
        <>
          {user.role === "member" && (
            <section className="mt-10 rounded-[20px] bg-royal p-8 text-white">
              <h2 className="font-heading text-3xl font-semibold">{t.memberTitle}</h2>
              <p className="mt-3 leading-[1.8]">{t.memberText}</p>
            </section>
          )}
          {user.role === "user" && (
            <section className="mt-10 rounded-[20px] border border-line bg-white p-8">
              <h2 className="font-heading text-3xl font-semibold">{t.userTitle}</h2>
              <p className="mt-3 leading-[1.8] text-muted">{t.userText}</p>
            </section>
          )}
          <p className="mt-8">
            <Link href={localize(lang, "/account/meetings")} className="inline-block rounded-full bg-pink px-6 py-3 font-bold text-white hover:bg-berry">
              {canManageMeetings(user.role) ? getDictionary(lang).meetings.meetings : getDictionary(lang).meetings.mine}
            </Link>
          </p>
          {canEditSlides(user.role) && (
            <p className="mt-8">
              <Link href={localize(lang, "/account/slides")} className="inline-block rounded-full bg-royal px-6 py-3 font-bold text-white hover:bg-night">
                {getDictionary(lang).slides.manage}
              </Link>
            </p>
          )}
          {manages.length > 0 && (
            <>
              <section className="mt-10">
                <h2 className="mb-4 font-heading text-3xl font-semibold">{t.addUser}</h2>
                <AddUserForm roles={manages} t={t} />
              </section>
              <section className="mt-12">
                <h2 className="mb-4 font-heading text-3xl font-semibold">{t.users}</h2>
                <ul className="space-y-3">
                  {(await store().listUsers()).map((other) => (
                    <UserRow key={other.id} user={other} manageable={other.id !== user.id && canManage(user.role, other.role)} t={t} />
                  ))}
                </ul>
              </section>
            </>
          )}
          <details className="mt-12 max-w-[420px]">
            <summary className="cursor-pointer font-bold">{t.changePassword}</summary>
            <div className="mt-4">
              <PasswordForm t={t} />
            </div>
          </details>
        </>
      )}
    </>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/account">) {
  const lang = toLang((await params).lang);

  return (
    <AuthShell lang={lang}>
      <Suspense fallback={<p className="text-muted">{getDictionary(lang).auth.loading}</p>}>
        <Account lang={lang} />
      </Suspense>
    </AuthShell>
  );
}
