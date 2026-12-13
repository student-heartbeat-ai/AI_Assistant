import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import LanguageSwitcher from "../../../components/LanguageSwitcher";
import { getDictionary, type Dictionary } from "@/dictionaries";
import { localize, toLang } from "@/lib/i18n";
import { isPaid, TEST_MODE } from "@/lib/safepay";
import { EMAIL, WHATSAPP } from "@/lib/site";

type Props = PageProps<"/[lang]/payment/success">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getDictionary(toLang((await params).lang)).payment.metaTitle };
}

// The redirect alone proves nothing, so the status is checked with Safepay.
async function Result({ searchParams, t }: { searchParams: Props["searchParams"]; t: Dictionary }) {
  const { tracker } = await searchParams;
  let paid = false;
  if (typeof tracker === "string" && /^track_[\w-]+$/.test(tracker)) {
    paid = await isPaid(tracker).catch((err) => {
      console.error("[Success] Status check failed:", err instanceof Error ? err.message : err);
      return false;
    });
  }

  return (
    <>
      {TEST_MODE && (
        <p role="note" className="mb-8 rounded-xl bg-sun px-4 py-3 font-bold text-ink">
          {t.payment.testNote}
        </p>
      )}
      <h1 className="font-heading text-4xl font-medium sm:text-5xl">
        {paid ? t.payment.okTitle : t.payment.failTitle}
      </h1>
      <p className="mt-5 leading-[1.8] text-muted">
        {paid ? t.payment.okText : t.payment.failText}
      </p>
      <p className="mt-4 text-sm text-muted">
        <bdi>{EMAIL}</bdi> · {t.footer.whatsapp}: <bdi>{WHATSAPP}</bdi>
        {typeof tracker === "string" && <span className="mt-2 block break-all">{t.payment.reference}: <bdi>{tracker}</bdi></span>}
      </p>
    </>
  );
}

export default async function Success({ params, searchParams }: Props) {
  const lang = toLang((await params).lang);
  const t = getDictionary(lang);

  return (
    <main className="mx-auto max-w-[640px] px-5 py-24 text-center">
      <LanguageSwitcher lang={lang} label={t.switcherLabel} className="mx-auto mb-10 w-fit" />
      <Suspense fallback={<p className="text-muted">{t.payment.checking}</p>}>
        <Result searchParams={searchParams} t={t} />
      </Suspense>
      <Link href={localize(lang, "/")} className="mt-10 inline-block rounded-full bg-pink px-7 py-3.5 font-bold text-white hover:bg-berry">
        {t.payment.home}
      </Link>
    </main>
  );
}
