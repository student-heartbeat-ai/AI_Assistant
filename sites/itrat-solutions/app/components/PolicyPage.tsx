import Link from "next/link";
import { getDictionary } from "@/dictionaries";
import { localize, type Lang } from "@/lib/i18n";
import Footer from "./Footer";
import LanguageSwitcher from "./LanguageSwitcher";

type Props = {
  lang: Lang;
  path: string;
  title: string;
  sections: { heading: string; text: string[] }[];
};

export default function PolicyPage({ lang, path, title, sections }: Props) {
  const t = getDictionary(lang);

  return (
    <>
      <header className="mx-auto flex max-w-[760px] flex-wrap items-center justify-between gap-3 px-5 py-6">
        <Link href={localize(lang, "/")} lang="en" dir="ltr" className="font-heading text-2xl font-semibold hover:text-berry">
          Itrat <em className="font-medium text-berry">Solutions</em>
        </Link>
        <LanguageSwitcher lang={lang} label={t.switcherLabel} />
      </header>
      <main className="mx-auto max-w-[760px] px-5 pb-20">
        <h1 className="font-heading text-4xl font-medium sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted">{t.policy.updated}</p>
        {t.policy.governs && (
          <p role="note" className="mt-6 rounded-xl border border-petal bg-blush px-4 py-3">
            {t.policy.governs}{" "}
            <a href={path} hrefLang="en" className="underline">
              {t.policy.englishLink}
            </a>
          </p>
        )}
        {sections.map((section) => (
          <section key={section.heading} className="mt-10">
            <h2 className="font-heading text-2xl font-semibold">{section.heading}</h2>
            {section.text.map((paragraph) => (
              <p key={paragraph} className="mt-3 leading-[1.8] text-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </main>
      <Footer lang={lang} />
    </>
  );
}
