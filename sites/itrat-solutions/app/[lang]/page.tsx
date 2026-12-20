import type { Metadata } from "next";
import Link from "next/link";
import Footer from "../components/Footer";
import LanguageSwitcher from "../components/LanguageSwitcher";
import MobileMenu from "../components/MobileMenu";
import PayButton from "../components/PayButton";
import HeroCarousel from "../components/slides/HeroCarousel";
import { homeSlides } from "@/lib/slides/public";
import { getDictionary } from "@/dictionaries";
import { alternates, LANGUAGES, localize, toLang } from "@/lib/i18n";
import { TEST_MODE } from "@/lib/safepay";
import { EMAIL, PLANS, WHATSAPP, formatPrice, mailto } from "@/lib/site";

const numerals = ["i", "ii", "iii", "iv", "v", "vi"];
// One colour along the top of each service card.
const cardTops = ["border-t-coral", "border-t-[#ff8a00]", "border-t-sunshine", "border-t-[#00c2a8]", "border-t-[#0b6bff]", "border-t-[#8e2de2]"];

const button = "inline-block rounded-full px-7 py-3.5 text-[15px] font-bold transition-colors";
const eyebrow = "text-xs font-bold uppercase tracking-[0.2em] text-berry";
const title = "font-heading font-medium text-4xl leading-[1.12] sm:text-[52px]";
const wrap = "mx-auto max-w-[1220px] px-5";

// An open Qur'an, drawn as a simple book on its stand (rehal). No scripture is
// written inside it, so the text is never shown too small to read.
function Logo() {
  return (
    <svg width="38" height="38" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-berry">
      <path d="M16 8C12.5 5 7.5 5 3 6.5V21c4.500-1.5 9.500-1.5 13 1.500 3.500-3 8.500-3 13-1.500V6.500C24.500 5 19.500 5 16 8ZM16 8v14.500" />
      <path d="M6.500 10.500c2-.4 4.200-.3 6 .6M6.500 14.500c2-.4 4.200-.3 6 .6M25.500 10.500c-2-.4-4.200-.3-6 .6M25.500 14.500c-2-.4-4.200-.3-6 .6" />
      <path d="M9 29l12-6M23 29l-12-6" />
    </svg>
  );
}

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  return { alternates: alternates(toLang((await params).lang), "/") };
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const lang = toLang((await params).lang);
  const t = getDictionary(lang);
  const slides = (await homeSlides(lang)).map((slide) => {
    const language = LANGUAGES.find((l) => l.code === slide.lang);
    return { ...slide, tag: language?.tag, dir: language?.dir };
  });
  const nav = [
    [t.nav.services, "#services"],
    [t.nav.couples, "#couples"],
    [t.nav.journey, "#journey"],
    [t.nav.plans, "#plans"],
    [t.nav.contact, "#contact"],
    [t.auth.signIn, localize(lang, "/login")],
  ];

  return (
    <>
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-5 lg:px-[72px]">
        <a href="#" lang="en" dir="ltr" className="flex items-center gap-3 font-heading text-[27px] font-semibold">
          <Logo />
          <span>
            Itrat <em className="font-medium text-berry">Solutions</em>
          </span>
        </a>
        <nav aria-label={t.nav.label} className="hidden flex-wrap items-center xl:flex gap-x-7 gap-y-2 text-[15px]">
          {nav.map(([label, href]) => (
            <a key={href} href={href} className="hover:text-berry">
              {label}
            </a>
          ))}
          <a href={mailto(t.mail.coaching)} className="rounded-full bg-pink px-5 py-2.5 font-bold text-white hover:bg-berry">
            {t.nav.cta}
          </a>
          <LanguageSwitcher lang={lang} label={t.switcherLabel} />
        </nav>
        <MobileMenu
          lang={lang}
          links={nav}
          cta={{ label: t.nav.cta, href: mailto(t.mail.coaching) }}
          labels={{ nav: t.nav.label, menu: t.nav.menu, close: t.nav.close, language: t.switcherLabel }}
        />
      </header>

      <main>
        <section className="hero-glow py-10 text-center text-white sm:py-12">
          <div className={wrap}>
            <p lang="ar" dir="rtl" className="font-arabic text-3xl leading-[2] sm:text-[40px]">
              بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
            </p>
            <p lang="en" dir="ltr" className="font-sans text-sm text-white/90">
              In the name of Allah (God), the Most Gracious, the Most Merciful
            </p>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-sun">{t.hero.eyebrow}</p>

            <div className="mt-6 grid items-center gap-8 border-t border-white/30 pt-8 lg:grid-cols-2 lg:gap-0">
              <div className="lg:pe-12 lg:text-start">
                <HeroCarousel
                  t={t.slides.carousel}
                  slides={slides}
                  welcome={
                    <>
                    <h1 className="font-heading text-4xl font-medium leading-[1.1] sm:text-[52px]">
                      {t.hero.headline1}
                      <em className="block text-sun">{t.hero.headline2}</em>
                    </h1>
                    <p className="mx-auto mt-6 max-w-[520px] text-lg leading-[1.8] text-white/90 lg:mx-0">
                      {t.hero.intro}
                    </p>
                    </>
                  }
                />
              </div>

              <div className="lg:border-s lg:border-white/30 lg:ps-12">
                <figure>
                  <blockquote>
                    <p lang="ar" dir="rtl" className="font-arabic text-3xl leading-[2] text-sun sm:text-[40px]">
                      عَلَّمَ الْإِنْسَانَ مَا لَمْ يَعْلَمْ
                    </p>
                    <p lang="en" dir="ltr" className="mx-auto mt-2 max-w-[440px] text-balance font-heading text-2xl italic">
                      Allah (God) has taught humankind that which it did not know.
                    </p>
                  </blockquote>
                  <figcaption className="mt-2 text-sm text-white/90">{t.hero.quranRef}</figcaption>
                </figure>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3.5">
              <a href={mailto(t.mail.start)} className={`${button} border-2 border-sun bg-sun text-night hover:bg-white`}>
                {t.hero.start}
              </a>
              <a href="#services" className={`${button} border-2 border-white hover:bg-white/15`}>
                {t.hero.explore}
              </a>
            </div>
          </div>
        </section>

        <section id="services" className={`${wrap} pb-14 pt-20 sm:pt-28`}>
          <div className="text-center">
            <p className={eyebrow}>{t.services.eyebrow}</p>
            <h2 className={`${title} mx-auto mt-4 max-w-[610px]`}>
              {t.services.title}
            </h2>
          </div>
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {t.services.items.map(([name, text], i) => (
              <article key={name} className={`rounded-[20px] border border-t-4 border-line bg-white p-8 ${cardTops[i]}`}>
                <span aria-hidden="true" className="grid size-[52px] place-items-center rounded-full bg-blush font-heading text-xl italic text-berry">
                  <bdi>{numerals[i]}</bdi>
                </span>
                <h3 className="mt-6 font-heading text-[27px] font-semibold leading-tight">{name}</h3>
                <p className="mt-3 text-base leading-[1.75] text-muted">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="couples" className={`${wrap} pb-20 pt-14 sm:pb-28`}>
          <div className="grid overflow-hidden rounded-[28px] bg-royal text-cream lg:grid-cols-[690fr_490fr]">
            <div className="p-8 sm:px-[70px] sm:py-[76px]">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-sun">
                {t.couples.eyebrow}
              </p>
              <h2 className={`${title} mt-5`}>
                {t.couples.title1} <em className="block text-sun">{t.couples.title2}</em>
              </h2>
              <p className="mt-6 max-w-[540px] text-[17px] leading-[1.9] text-[#e6eeff]">
                {t.couples.text}
              </p>
              <a href={mailto(t.mail.couples)} className={`${button} mt-9 bg-sun text-ink hover:bg-cream`}>
                {t.couples.cta}
              </a>
            </div>
            <div className="grid min-h-64 place-items-center bg-coral">
              <svg width="240" height="240" viewBox="0 0 240 240" fill="none" stroke="#ffe14d" strokeWidth="1.5" aria-hidden="true">
                <circle cx="120" cy="120" r="118" strokeOpacity="0.35" />
                <circle cx="95" cy="120" r="78" />
                <circle cx="145" cy="120" r="78" />
                <circle cx="120" cy="120" r="6" fill="#ffe14d" stroke="none" />
              </svg>
            </div>
          </div>
        </section>

        <section id="journey" className="bg-sand py-20 sm:py-[100px]">
          <div className={wrap}>
            <div className="text-center">
              <p className={eyebrow}>{t.journey.eyebrow}</p>
              <h2 className={`${title} mx-auto mt-4 max-w-[600px]`}>{t.journey.title}</h2>
            </div>
            <ol className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {t.journey.items.map(([name, text], i) => (
                <li key={name} className="border-t-2 border-pink pt-7">
                  <span className="font-heading text-5xl italic text-berry"><bdi>{`0${i + 1}`}</bdi></span>
                  <h3 className="mt-3 font-heading text-[26px] font-semibold">{name}</h3>
                  <p className="mt-2 text-base leading-[1.75] text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="plans" className={`${wrap} py-20 text-center sm:py-[110px]`}>
          <p className={eyebrow}>{t.plans.eyebrow}</p>
          <h2 className={`${title} mt-4`}>{t.plans.title}</h2>
          <p className="mx-auto mt-6 max-w-[600px] leading-[1.9] text-muted">
            {t.plans.intro}
          </p>
          {TEST_MODE && (
            <p role="note" className="mx-auto mt-6 max-w-[600px] rounded-xl bg-sun px-4 py-3 font-bold text-ink">
              {t.plans.testNote}
            </p>
          )}
          <div className="mt-14 grid items-stretch gap-6 text-start lg:grid-cols-3">
            {PLANS.map((plan) => {
              const words = t.plans.items[plan.id];
              return (
              <article
                key={plan.id}
                className={`flex flex-col rounded-[20px] border p-8 ${plan.featured ? "border-royal bg-royal text-cream" : "border-line bg-white"}`}
              >
                <p className={`text-xs font-bold uppercase tracking-[0.2em] ${plan.featured ? "text-sun" : "text-berry"}`}>
                  {plan.featured ? t.plans.recommended : t.plans.individual}
                </p>
                <h3 className="mt-4 font-heading text-[30px] font-semibold leading-tight">{words.name}</h3>
                <p className="mt-1">{words.summary}</p>
                <p className="mt-6 font-heading text-5xl font-semibold"><bdi lang="en" className="font-heading">{formatPrice(plan.price)}</bdi></p>
                <ul className="mt-6 flex-1 list-disc space-y-2 ps-5 leading-relaxed">
                  {words.includes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <PayButton
                  planId={plan.id}
                  testMode={TEST_MODE}
                  label={t.plans.pay.replace("{name}", words.name)}
                  lang={lang}
                  t={t.pay}
                  className={`${button} mt-8 text-center ${plan.featured ? "bg-sun text-ink hover:bg-cream" : "bg-pink text-white hover:bg-berry"}`}
                />
                <Link href={localize(lang, "/refund-policy")} className="mt-3 text-center text-sm underline">
                  {t.plans.refundLink}
                </Link>
              </article>
              );
            })}
          </div>
        </section>

        <section className="bg-sunshine px-5 py-20 text-center sm:py-[92px]">
          <svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="mx-auto text-berry">
            <circle cx="15" cy="15" r="4" />
            <path d="M15 1v10M15 19v10M1 15h10M19 15h10M5 5l7 7M18 18l7 7M25 5l-7 7M12 18l-7 7" />
          </svg>
          <p className="mx-auto mt-7 max-w-[800px] font-heading text-3xl italic leading-[1.35] sm:text-[42px]">
            {t.quote}
          </p>
        </section>

        <section id="contact" className={`${wrap} flex flex-wrap items-center justify-between gap-8 py-20 sm:py-[115px]`}>
          <div>
            <p className={eyebrow}>{t.contact.eyebrow}</p>
            <h2 className={`${title} mt-4`}>{t.contact.title}</h2>
            <p className="mt-5 text-muted">{t.contact.text}</p>
            <p className="mt-2 text-muted">{t.footer.whatsapp}: <bdi>{WHATSAPP}</bdi></p>
          </div>
          <a href={mailto(t.mail.hello)} className="flex items-center gap-4 rounded-[20px] border-2 border-pink bg-white px-6 py-6 font-heading text-2xl font-semibold hover:bg-rose sm:px-9 sm:text-[28px]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-berry">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            <span className="break-all">{EMAIL}</span>
          </a>
        </section>
      </main>

      <Footer lang={lang} />
    </>
  );
}
