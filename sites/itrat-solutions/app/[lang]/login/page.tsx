import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AuthShell from "../../components/auth/AuthShell";
import { LoginForm } from "../../components/auth/forms";
import { getDictionary } from "@/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { localize, toLang, type Lang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).auth.signInTitle, robots: { index: false } };
}

async function Login({ lang }: { lang: Lang }) {
  if (await getCurrentUser().catch(() => null)) redirect(localize(lang, "/account"));
  return <LoginForm lang={lang} t={getDictionary(lang).auth} />;
}

export default async function Page({ params }: PageProps<"/[lang]/login">) {
  const lang = toLang((await params).lang);
  const t = getDictionary(lang).auth;

  return (
    <AuthShell lang={lang}>
      <div className="mx-auto max-w-[420px] pt-8">
        <h1 className="font-heading text-4xl font-medium">{t.signInTitle}</h1>
        <p className="mb-8 mt-3 text-muted">{t.signInNote}</p>
        <Suspense fallback={<p className="text-muted">{t.loading}</p>}>
          <Login lang={lang} />
        </Suspense>
      </div>
    </AuthShell>
  );
}
