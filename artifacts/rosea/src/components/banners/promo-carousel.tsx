import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { getGetPromotionalBannersQueryKey, useGetPromotionalBanners, type PromotionalBanner } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { BANNER_TEXT, bannerAssetUrl, bannerTarget } from "./banner-utils";

const INTERVAL = 4500;
const STEP = 70; // % of slide width between neighbours; side slides sit behind the center
const mod = (a: number, n: number) => ((a % n) + n) % n;

function SlideLink({ banner, children, suppress, active }: { banner: PromotionalBanner; children: ReactNode; suppress: () => boolean; active: boolean }) {
  const target = bannerTarget(banner.destination);
  const onClickCapture = (e: React.MouseEvent) => { if (suppress()) { e.preventDefault(); e.stopPropagation(); } };
  const cls = "promo-slide-link block h-full w-full";
  if (!active || !target) return <div className="h-full w-full">{children}</div>;
  if (target.kind === "internal") return <Link href={target.href} className={cls} onClickCapture={onClickCapture} draggable={false} data-testid={`link-banner-${banner.id}`}>{children}</Link>;
  return <a href={target.href} target="_blank" rel="noopener noreferrer" className={cls} onClickCapture={onClickCapture} draggable={false} data-testid={`link-banner-${banner.id}`}>{children}</a>;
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

  // pos is an unbounded virtual position; slides are keyed by absolute position so wrap never rewinds the track.
  const [pos, setPos] = useState(0);
  const index = n ? mod(pos, n) : 0;
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [docHidden, setDocHidden] = useState(() => typeof document !== "undefined" && document.hidden);

  useEffect(() => {
    const onVis = () => setDocHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const go = useCallback((delta: number) => { if (n >= 2) setPos((p) => p + delta); }, [n]);
  const goTo = (i: number) => {
    if (!n) return;
    let d = mod(i - index, n);
    if (d > n / 2) d -= n;
    setPos((p) => p + d);
  };

  const autoplay = n > 1 && !reduced && !userPaused && !hover && !focusWithin && !docHidden;
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setTimeout(() => go(1), INTERVAL);
    return () => window.clearTimeout(id);
  }, [autoplay, pos, go]);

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
      go((rtl ? dx > 0 : dx < 0) ? 1 : -1);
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
    return <section className="promo-carousel w-full min-w-0" aria-hidden="true"><div className="promo-stage promo-skeleton" /></section>;
  }
  if (query.isError || n === 0) return null;

  // Keep every possible dot destination mounted before it moves into the centre.
  // Otherwise a jump across three or more banners would mount at its final position and snap.
  const radius = Math.max(2, Math.ceil(n / 2));
  const range = n > 1 ? Array.from({ length: radius * 2 + 1 }, (_, i) => i - radius) : [0];
  const sign = rtl ? -1 : 1;

  return (
    <section
      className="promo-carousel w-full min-w-0"
      role="region"
      aria-roledescription="carousel"
      aria-label={tx.region}
      data-testid="section-promo-carousel"
      onFocus={() => setFocusWithin(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusWithin(false); }}
      onKeyDown={onKeyDown}
    >
      <div
        className="promo-stage"
        dir="ltr"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { start.current = null; }}
        aria-live={autoplay ? "off" : "polite"}
      >
        {range.map((off) => {
          const k = pos + off;
          const b = banners[mod(k, n)];
          const active = off === 0;
          const far = Math.abs(off) > 1;
          return (
            <motion.div
              key={k}
              className={active ? "promo-slide" : "promo-slide promo-slide--side"}
              style={{ zIndex: 3 - Math.abs(off) }}
              initial={false}
              animate={{ x: `${sign * off * STEP}%`, scale: active ? 1 : 0.86, opacity: far ? 0 : 1 }}
              transition={{ duration: reduced ? 0 : 0.6, ease: [0.2, 0.7, 0.2, 1] }}
              role="group"
              aria-roledescription="slide"
              aria-label={tx.slide(mod(k, n) + 1, n)}
              aria-hidden={!active}
              inert={!active}
            >
              <SlideLink banner={b} suppress={suppress} active={active}>
                <img src={bannerAssetUrl(b.imageUrl)} alt={lang === "ar" ? b.titleAr : b.titleEn}
                  width={b.width} height={b.height} draggable={false} fetchPriority={active ? "high" : "low"} />
              </SlideLink>
            </motion.div>
          );
        })}
      </div>

      {n > 1 && (
        <>
          <div className="promo-dots">
            {banners.map((b, i) => (
              <button key={b.id} type="button" onClick={() => goTo(i)} aria-label={tx.goTo(i + 1)} aria-current={i === index ? "true" : undefined}
                className="promo-dot-hit" data-testid={`button-banner-dot-${i}`}>
                <span className={i === index ? "promo-dot promo-dot--on" : "promo-dot"} />
              </button>
            ))}
          </div>
          {!reduced && (
            <button type="button" onClick={() => setUserPaused((p) => !p)} aria-pressed={userPaused}
              className="sr-only rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-[hsl(var(--wine))] focus:not-sr-only focus:mx-auto focus:mt-1 focus:block"
              data-testid="button-banner-playpause">
              {userPaused ? tx.play : tx.pause}
            </button>
          )}
        </>
      )}
    </section>
  );
}
