import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { getGetPromotionalBannersQueryKey, useGetPromotionalBanners, type PromotionalBanner } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { BANNER_TEXT, bannerAssetUrl, bannerTarget } from "./banner-utils";

const INTERVAL = 4500;

function SlideLink({ banner, children, suppress }: { banner: PromotionalBanner; children: ReactNode; suppress: () => boolean }) {
  const target = bannerTarget(banner.destination);
  const onClickCapture = (e: React.MouseEvent) => { if (suppress()) { e.preventDefault(); e.stopPropagation(); } };
  const cls = "promo-slide-link block h-full w-full";
  if (target?.kind === "internal") return <Link href={target.href} className={cls} onClickCapture={onClickCapture} draggable={false} data-testid={`link-banner-${banner.id}`}>{children}</Link>;
  if (target?.kind === "external") return <a href={target.href} target="_blank" rel="noopener noreferrer" className={cls} onClickCapture={onClickCapture} draggable={false} data-testid={`link-banner-${banner.id}`}>{children}</a>;
  return <div className="h-full w-full">{children}</div>;
}

function Slide({ banner, dirSign, reduced, suppress }: { banner: PromotionalBanner; dirSign: number; reduced: boolean; suppress: () => boolean }) {
  const { lang } = useI18n();
  const present = useIsPresent();
  const title = lang === "ar" ? banner.titleAr : banner.titleEn;
  const src = bannerAssetUrl(banner.imageUrl);
  const offset = reduced ? 0 : 36 * dirSign;
  return (
    <motion.div
      className="promo-slide absolute inset-0"
      initial={{ opacity: 0, x: offset }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -offset }}
      transition={{ duration: reduced ? 0 : 0.6, ease: [0.2, 0.7, 0.2, 1] }}
      inert={!present}
      aria-hidden={!present}
    >
      <SlideLink banner={banner} suppress={suppress}>
        <img src={src} alt={title} width={banner.width} height={banner.height}
          className="h-full w-full object-contain" draggable={false} fetchPriority="high" />
      </SlideLink>
    </motion.div>
  );
}

export function PromoCarousel() {
  const { lang, dir } = useI18n();
  const tx = BANNER_TEXT[lang];
  const reduced = useReducedMotion() ?? false;
  const query = useGetPromotionalBanners({
    query: { queryKey: getGetPromotionalBannersQueryKey(), staleTime: 30_000, refetchInterval: 30_000, refetchOnWindowFocus: true, retry: 1 },
  });
  const banners = (query.data ?? []).filter((b) => b.active);
  const n = banners.length;

  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(1);
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [docHidden, setDocHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const nextImage = banners[(index + 1) % n]?.imageUrl;
  const preloaded = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!nextImage) return;
    const image = new Image();
    image.src = bannerAssetUrl(nextImage);
    preloaded.current = image;
    return () => { preloaded.current = null; };
  }, [nextImage]);

  useEffect(() => {
    const onVis = () => setDocHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => { if (n && index >= n) setIndex(0); }, [n, index]);

  const go = useCallback((delta: number) => {
    if (n < 2) return;
    setStep(delta >= 0 ? 1 : -1);
    setIndex((i) => (i + delta + n) % n);
  }, [n]);
  const goTo = (i: number) => { setStep(i >= index ? 1 : -1); setIndex(i); };

  const autoplay = n > 1 && !reduced && !userPaused && !hover && !focusWithin && !docHidden;
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setTimeout(() => go(1), INTERVAL);
    return () => window.clearTimeout(id);
  }, [autoplay, index, go]);

  // Native pointer swipe, horizontal only; vertical scroll left to the browser via touch-action: pan-y.
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const rtl = dir === "rtl";
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiped.current = false;
  };
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current; start.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      swiped.current = true;
      window.setTimeout(() => { swiped.current = false; }, 400);
      const forward = rtl ? dx > 0 : dx < 0;
      go(forward ? 1 : -1);
    }
  };
  const suppress = () => swiped.current;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(rtl ? -1 : 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(rtl ? 1 : -1); }
    else if (e.key === "Home") { e.preventDefault(); goTo(0); }
    else if (e.key === "End") { e.preventDefault(); goTo(n - 1); }
  };

  if (query.isLoading) {
    return (
      <section className="w-full min-w-0" aria-hidden="true">
        <div className="promo-stage promo-skeleton" />
      </section>
    );
  }
  if (query.isError || n === 0) return null;

  const current = banners[Math.min(index, n - 1)];
  const dirSign = (rtl ? -1 : 1) * step;

  return (
    <section
      className="promo-carousel w-full min-w-0"
      role="region"
      aria-roledescription="carousel"
      aria-label={tx.region}
      data-testid="section-promo-carousel"
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusWithin(false); }}
    >
      <div
        className="promo-stage group"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onKeyDown={onKeyDown}
      >
        <div
          className="promo-viewport"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { start.current = null; }}
          aria-live={autoplay ? "off" : "polite"}
        >
          <div role="group" aria-roledescription="slide" aria-label={tx.slide(index + 1, n)} className="absolute inset-0">
            <AnimatePresence initial={false} custom={dirSign}>
              <Slide key={current.id} banner={current} dirSign={dirSign} reduced={reduced} suppress={suppress} />
            </AnimatePresence>
          </div>
        </div>

        {n > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={tx.prev} className="promo-arrow start-3" data-testid="button-banner-prev">
              <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={tx.next} className="promo-arrow end-3" data-testid="button-banner-next">
              <ChevronRight className="h-5 w-5 rtl:-scale-x-100" />
            </button>
          </>
        )}
      </div>

      {n > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          {!reduced && (
            <button type="button" onClick={() => setUserPaused((p) => !p)} aria-pressed={userPaused}
              aria-label={userPaused ? tx.play : tx.pause}
              className="grid h-8 w-8 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] transition hover:bg-secondary"
              data-testid="button-banner-playpause">
              {userPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          )}
          <div className="flex items-center gap-1">
            {banners.map((b, i) => (
              <button key={b.id} type="button" onClick={() => goTo(i)} aria-label={tx.goTo(i + 1)} aria-current={i === index ? "true" : undefined}
                className="promo-dot-hit" data-testid={`button-banner-dot-${i}`}>
                <span className={i === index ? "promo-dot promo-dot--on" : "promo-dot"} />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
