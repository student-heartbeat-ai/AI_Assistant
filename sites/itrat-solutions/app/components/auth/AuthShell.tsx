import Link from "next/link";
import { getDictionary } from "@/dictionaries";
import { localize, type Lang } from "@/lib/i18n";
import Footer from "../Footer";
import LanguageSwitcher from "../LanguageSwitcher";

export default function AuthShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const t = getDictionary(lang);
  return (
    <>
      <header className="mx-auto flex max-w-[860px] flex-wrap items-center justify-between gap-3 px-5 py-6">
        <Link href={localize(lang, "/")} lang="en" dir="ltr" className="font-heading text-2xl font-semibold hover:text-berry">
          Itrat <em className="font-medium text-berry">Solutions</em>
        </Link>
        <LanguageSwitcher lang={lang} label={t.switcherLabel} />
      </header>
      <main className="mx-auto min-h-[60vh] max-w-[860px] px-5 pb-20">{children}</main>
      <Footer lang={lang} />
    </>
  );
}
