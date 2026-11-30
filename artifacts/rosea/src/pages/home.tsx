import { Link } from "wouter";
import { ArrowRight, Gift, Heart, KeyRound, MessageCircleHeart, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { CATEGORIES, GAMES, OFFERS, getGame } from "@/data/catalog";
import { img } from "@/config";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import { GameCard } from "@/components/shop/game-card";
import { SectionHead } from "@/components/shop/page-head";
import { Sparkle } from "@/components/shop/logo";
import { ReviewsCarousel } from "@/components/shop/reviews";
import { FaqList } from "@/components/shop/faq-list";
import { SocialCards } from "@/components/shop/social";
import { PromoCarousel } from "@/components/banners/promo-carousel";

const CAT_IMG: Record<string, string> = { moba: "mlbb.jpg", rpg: "genshin.jpg", "battle-royale": "pubg.jpg", romance: "lads.jpg", sandbox: "roblox.jpg" };
const HERO_BACKGROUND_STARS = [
  { x: 54, y: 82, scale: 0.45, opacity: 0.34, twinkle: false, delay: 0, duration: 5.8 },
  { x: 148, y: 74, scale: 0.62, opacity: 0.38, twinkle: true, delay: 0, duration: 5.4 },
  { x: 233, y: 107, scale: 0.36, opacity: 0.3, twinkle: false, delay: 0, duration: 5.8 },
  { x: 355, y: 65, scale: 0.48, opacity: 0.34, twinkle: true, delay: 1.3, duration: 6.4 },
  { x: 486, y: 108, scale: 0.55, opacity: 0.36, twinkle: false, delay: 0, duration: 5.8 },
  { x: 112, y: 180, scale: 0.34, opacity: 0.32, twinkle: true, delay: 2.1, duration: 5.8 },
  { x: 207, y: 200, scale: 0.43, opacity: 0.34, twinkle: false, delay: 0, duration: 5.8 },
  { x: 305, y: 164, scale: 0.35, opacity: 0.3, twinkle: true, delay: 0.6, duration: 7 },
  { x: 415, y: 198, scale: 0.52, opacity: 0.36, twinkle: false, delay: 0, duration: 5.8 },
  { x: 525, y: 235, scale: 0.36, opacity: 0.32, twinkle: true, delay: 3.4, duration: 6.2 },
  { x: 67, y: 303, scale: 0.5, opacity: 0.35, twinkle: false, delay: 0, duration: 5.8 },
  { x: 160, y: 332, scale: 0.37, opacity: 0.31, twinkle: true, delay: 1.8, duration: 5.5 },
  { x: 278, y: 292, scale: 0.44, opacity: 0.34, twinkle: false, delay: 0, duration: 5.8 },
  { x: 365, y: 350, scale: 0.52, opacity: 0.36, twinkle: true, delay: 2.8, duration: 7.2 },
  { x: 466, y: 322, scale: 0.36, opacity: 0.31, twinkle: false, delay: 0, duration: 5.8 },
  { x: 552, y: 401, scale: 0.46, opacity: 0.34, twinkle: true, delay: 0.9, duration: 6.3 },
  { x: 108, y: 475, scale: 0.32, opacity: 0.3, twinkle: false, delay: 0, duration: 5.8 },
  { x: 224, y: 510, scale: 0.42, opacity: 0.34, twinkle: true, delay: 4.1, duration: 5.7 },
  { x: 342, y: 466, scale: 0.34, opacity: 0.31, twinkle: false, delay: 0, duration: 5.8 },
  { x: 450, y: 520, scale: 0.48, opacity: 0.35, twinkle: true, delay: 2.5, duration: 6.8 },
] as const;

function ViewAll({ href, label, id }: { href: string; label: string; id: string }) {
  return (
    <Link href={href} data-testid={`link-viewall-${id}`} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold text-[hsl(var(--wine))] hover:bg-secondary">
      {label}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
    </Link>
  );
}

function Hero() {
  const { t } = useI18n();
  const cards = [
    { src: "genshin.jpg", cls: "start-0 top-6 w-[52%] -rotate-6 z-10" },
    { src: "lads.jpg", cls: "start-[30%] top-0 w-[46%] rotate-3 z-20" },
    { src: "hsr.jpg", cls: "end-0 top-[34%] w-[42%] rotate-[8deg] z-30" },
  ];
  return (
    <section className="hero-wash relative overflow-hidden">
      <svg aria-hidden="true" viewBox="0 0 600 600" className="pointer-events-none absolute -end-40 -top-32 z-0 h-[560px] w-[560px] text-[hsl(346_70%_86%)]">
        {HERO_BACKGROUND_STARS.map((star) => (
          <path
            key={`${star.x}-${star.y}`}
            d="M0-8 1.9-1.9 8 0 1.9 1.9 0 8-1.9 1.9-8 0-1.9-1.9Z"
            transform={`translate(${star.x} ${star.y}) scale(${star.scale})`}
            className={star.twinkle ? "home-background-star home-background-star--twinkle" : "home-background-star"}
            style={star.twinkle
              ? { animationDelay: `${star.delay}s`, animationDuration: `${star.duration}s` }
              : { opacity: star.opacity }}
          />
        ))}
      </svg>
      <Sparkle className="twinkle absolute start-[8%] top-10 h-5 w-5 text-[hsl(var(--primary))]" />
      <Sparkle className="twinkle absolute bottom-16 start-[44%] h-3 w-3 text-[hsl(var(--rose))]" />
      <Sparkle className="twinkle absolute end-[6%] top-[60%] h-6 w-6 text-[hsl(346_70%_82%)]" />

      <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:pb-24 md:pt-16">
        <div>
          <p className="rise inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-bold text-[hsl(var(--wine))] shadow-sm">
            <Sparkle className="h-3 w-3 text-[hsl(var(--primary))]" />{t.hero.badge}
          </p>
          <div className="relative mt-5">
            <Sparkle
              className="hero-heading-sparkle hero-heading-sparkle--left pointer-events-none absolute -start-6 top-[36%] h-6 w-6 text-[hsl(var(--primary))] md:-start-8 md:h-8 md:w-8"
            />
            <Sparkle
              className="hero-heading-sparkle hero-heading-sparkle--upper pointer-events-none absolute -end-6 top-0 h-6 w-6 text-[hsl(var(--rose))] md:-end-8 md:h-8 md:w-8"
            />
            <Sparkle
              className="hero-heading-sparkle hero-heading-sparkle--lower pointer-events-none absolute -end-6 bottom-[8%] h-5 w-5 text-[hsl(var(--primary))] md:h-6 md:w-6"
            />
            <h1 className="rise text-[2.6rem] italic leading-[1.05] sm:text-6xl md:text-[4.1rem] rtl:not-italic" style={{ animationDelay: "60ms" }} data-testid="text-hero-title">
              {t.hero.title}
              <Heart aria-hidden="true" className="ms-2 inline h-[0.6em] w-[0.6em] -translate-y-1 fill-[hsl(var(--primary))] text-[hsl(var(--primary))] ltr:inline rtl:hidden" />
            </h1>
          </div>
          <p className="rise mt-5 max-w-lg text-[15px] leading-relaxed text-foreground/75 md:text-base" style={{ animationDelay: "120ms" }}>{t.hero.body}</p>
          <div className="rise mt-7 flex flex-wrap gap-3" style={{ animationDelay: "180ms" }}>
            <Link href="/games?popular=1" data-testid="link-hero-shop" className="btn-rose inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-bold transition hover:-translate-y-0.5">
              {t.hero.shop}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
            </Link>
            <Link href="/games" data-testid="link-hero-browse" className="btn-outline inline-flex h-12 items-center rounded-full px-6 text-sm font-bold transition hover:-translate-y-0.5">{t.hero.browse}</Link>
          </div>
          <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold text-[hsl(var(--wine))]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card/70 px-3 py-1.5"><MessageCircleHeart className="h-3.5 w-3.5" />{t.hero.chip1}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card/70 px-3 py-1.5"><KeyRound className="h-3.5 w-3.5" />{t.hero.chip2}</span>
          </div>
        </div>
        <div className="relative mx-auto aspect-[1/0.92] w-full max-w-[460px]" aria-hidden="true">
          {cards.map((c, i) => (
            <motion.div key={c.src} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
              className={`absolute ${c.cls}`}>
              <div className={i === 1 ? "drift" : ""}>
                <img src={img(c.src)} alt="" className="aspect-[4/5] w-full rounded-[1.6rem] border-[6px] border-[hsl(30_60%_99%)] object-cover shadow-[0_24px_50px_-24px_hsl(343_50%_30%/.55)]" />
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { t, l } = useI18n();
  usePageMeta(t.meta.homeTitle, t.meta.homeDesc, t.meta.suffix);
  const featured = GAMES.filter((g) => g.featured);
  const popular = GAMES.filter((g) => g.popular);
  const benefits = [
    { Icon: MessageCircleHeart, h: t.home.benefit1, d: t.home.benefit1d },
    { Icon: KeyRound, h: t.home.benefit2, d: t.home.benefit2d },
    { Icon: ShieldCheck, h: t.home.benefit3, d: t.home.benefit3d },
  ];
  return (
    <>
      <Hero />
      <PromoCarousel />

      <section className="mx-auto max-w-6xl px-5 pt-14" aria-labelledby="h-featured">
        <SectionHead title={t.home.featuredTitle} sub={t.home.featuredSub} action={<ViewAll href="/games" label={t.home.viewAll} id="featured" />} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-6">
          {featured.map((g) => <GameCard key={g.slug} game={g} />)}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-16">
        <SectionHead title={t.home.popularTitle} sub={t.home.popularSub} action={<ViewAll href="/games?popular=1" label={t.home.viewAll} id="popular" />} />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {popular.map((g) => <GameCard key={g.slug} game={g} badge={t.home.popularBadge} />)}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-16">
        <SectionHead title={t.home.offersTitle} sub={t.home.offersSub} />
        {OFFERS.length === 0 ? (
          <div className="soft-card flex flex-col items-start gap-4 rounded-[1.8rem] bg-[linear-gradient(120deg,hsl(346_75%_94%),hsl(30_60%_98%))] p-6 sm:flex-row sm:items-center" data-testid="status-no-offers">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-card text-[hsl(var(--wine))]"><Gift className="h-6 w-6" /></span>
            <div className="flex-1"><p className="font-bold text-[hsl(var(--wine))]">{t.offers.noneTitle}</p><p className="mt-1 text-sm text-muted-foreground">{t.offers.noneBody}</p></div>
            <Link href="/offers" className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold" data-testid="link-home-offers">{t.nav.offers}</Link>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {OFFERS.map((o) => { const g = getGame(o.gameSlug); return g && (
              <Link key={o.packageId} href={`/game/${g.slug}`} className="soft-card flex items-center gap-4 rounded-[1.6rem] p-3">
                <img src={img(g.image)} alt="" className="h-20 w-16 rounded-xl object-cover" />
                <div><p className="font-bold text-[hsl(var(--wine))]">{l(o.title)}</p><p className="text-sm text-muted-foreground">{l(o.detail)}</p></div>
              </Link>); })}
          </div>
        )}
      </section>

      <section className="pt-16">
        <div className="mx-auto max-w-6xl px-5 text-center">
          <h2 className="text-3xl md:text-4xl">{t.home.reviewsTitle}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t.home.reviewsSub}</p>
        </div>
        <div className="mx-auto mt-6 max-w-6xl px-5"><ReviewsCarousel /></div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-16">
        <SectionHead title={t.home.categoriesTitle} sub={t.home.categoriesSub} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map((c) => {
            const n = GAMES.filter((g) => g.category === c).length;
            return (
              <Link key={c} href={`/games?cat=${c}`} data-testid={`card-category-${c}`} className="soft-card group flex items-center gap-3 rounded-full p-1.5 pe-4 transition hover:-translate-y-0.5">
                <img src={img(CAT_IMG[c])} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                <span className="min-w-0"><span className="block truncate text-sm font-bold text-[hsl(var(--wine))]">{t.categories[c]}</span><span className="text-xs text-muted-foreground">{t.gameCount(n)}</span></span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 pt-16">
        <SectionHead title={t.home.faqTitle} action={<ViewAll href="/faq" label={t.home.faqAll} id="faq" />} />
        <FaqList limit={4} />
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-16">
        <div className="rounded-[2rem] bg-[linear-gradient(135deg,hsl(346_72%_93%),hsl(30_60%_97%)_70%)] p-6 md:p-10">
          <p className="mx-auto max-w-2xl text-center font-serif text-xl leading-relaxed text-[hsl(var(--wine))] md:text-2xl">{t.home.statement}</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {benefits.map(({ Icon, h, d }) => (
              <div key={h} className="rounded-[1.4rem] bg-card/80 p-4"><Icon className="h-5 w-5 text-[hsl(var(--rose))]" /><p className="mt-2 font-bold text-[hsl(var(--wine))]">{h}</p><p className="mt-1 text-sm text-muted-foreground">{d}</p></div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <h2 className="text-3xl">{t.home.socialTitle}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{t.home.socialSub}</p>
          </div>
          <div className="mt-6"><SocialCards /></div>
        </div>
      </section>
    </>
  );
}
