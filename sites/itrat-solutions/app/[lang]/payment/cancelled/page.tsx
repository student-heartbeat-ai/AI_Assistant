import type { Metadata } from "next";
import Link from "next/link";
import LanguageSwitcher from "../../../components/LanguageSwitcher";
import { getDictionary } from "@/dictionaries";
import { localize, toLang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/payment/cancelled">): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).payment.cancelMetaTitle };
}

export default async function Cancelled({ params }: PageProps<"/[lang]/payment/cancelled">) {
  const lang = toLang((await params).lang);
  const t = getDictionary(lang);

  return (
    <main className="mx-auto max-w-[640px] px-5 py-24 text-center">
      <LanguageSwitcher lang={lang} label={t.switcherLabel} className="mx-auto mb-10 w-fit" />
      <h1 className="font-heading text-4xl font-medium sm:text-5xl">{t.payment.cancelTitle}</h1>
      <p className="mt-5 leading-[1.8] text-muted">{t.payment.cancelText}</p>
      <Link href={localize(lang, "/") + "#plans"} className="mt-10 inline-block rounded-full bg-pink px-7 py-3.5 font-bold text-white hover:bg-berry">
        {t.payment.back}
      </Link>
    </main>
  );
}
