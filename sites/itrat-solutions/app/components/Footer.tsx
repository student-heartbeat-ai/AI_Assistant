import Link from "next/link";
import { getDictionary } from "@/dictionaries";
import { localize, type Lang } from "@/lib/i18n";
import { ADDRESS, EMAIL, PHONE, WHATSAPP } from "@/lib/site";

export default function Footer({ lang }: { lang: Lang }) {
  const t = getDictionary(lang).footer;

  return (
    <footer className="bg-night text-sm text-[#d9cfdf]">
      <div className="mx-auto flex max-w-[1220px] flex-col gap-4 px-5 py-10">
        <nav aria-label={t.policiesLabel} className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href={localize(lang, "/refund-policy")} className="hover:text-cream">{t.refund}</Link>
          <Link href={localize(lang, "/privacy")} className="hover:text-cream">{t.privacy}</Link>
          <Link href={localize(lang, "/terms")} className="hover:text-cream">{t.terms}</Link>
        </nav>
        <p>
          <bdi>{EMAIL}</bdi> · {t.whatsapp}: <bdi>{WHATSAPP}</bdi> · {t.phone}: <bdi>{PHONE}</bdi> · <bdi>{ADDRESS}</bdi>
        </p>
        <div className="flex flex-wrap justify-between gap-3">
          <p>
            &copy; 2026 <bdi>Itrat Solutions</bdi>
          </p>
          <p>{t.disclaimer}</p>
        </div>
      </div>
    </footer>
  );
}
