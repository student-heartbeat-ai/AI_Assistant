import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AuthShell from "../../../components/auth/AuthShell";
import { SlideForm, SlideRow } from "../../../components/slides/SlideManager";
import { getDictionary } from "@/dictionaries";
import { canEditSlides } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { localize, toLang, type Lang } from "@/lib/i18n";
import { listSlides } from "@/lib/slides/store";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/slides">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).slides.manage, robots: { index: false } };
}

async function Slides({ lang }: { lang: Lang }) {
  const user = await getCurrentUser();
  if (!user) redirect(localize(lang, "/login"));
  if (user.mustChangePassword || !canEditSlides(user.role)) redirect(localize(lang, "/account"));
  const t = getDictionary(lang).slides;
  const slides = await listSlides();

  return (
    <>
      <Link href={localize(lang, "/account")} className="text-sm font-bold underline">
        {t.back}
      </Link>
      <h1 className="mt-4 font-heading text-4xl font-medium">{t.manage}</h1>
      <p className="mt-3 text-muted">{t.intro}</p>
      <section className="mt-8 max-w-[520px]">
        <h2 className="mb-4 font-heading text-3xl font-semibold">{t.add}</h2>
        <SlideForm t={t} />
      </section>
      <section className="mt-12">
        {slides.length === 0 ? (
          <p className="text-muted">{t.none}</p>
        ) : (
          <ul className="space-y-3">
            {slides.map((slide, i) => (
              <SlideRow key={slide.id} slide={slide} first={i === 0} last={i === slides.length - 1} t={t} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default async function Page({ params }: PageProps<"/[lang]/account/slides">) {
  const lang = toLang((await params).lang);

  return (
    <AuthShell lang={lang}>
      <Suspense fallback={<p className="text-muted">{getDictionary(lang).auth.loading}</p>}>
        <Slides lang={lang} />
      </Suspense>
    </AuthShell>
  );
}
