import { useRef } from "react";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { SAMPLE_REVIEWS } from "@/data/reviews";
import { useI18n } from "@/lib/i18n";

export function ReviewsCarousel() {
  const { t, dir, lang } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const go = (step: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-card]");
    const w = (card?.offsetWidth ?? 260) + 16;
    // In RTL, "next" content lies to the left (negative scrollLeft).
    el.scrollBy({ left: step * w * (dir === "rtl" ? -1 : 1), behavior: "smooth" });
  };
  return (
    <div className="relative">
      <div ref={ref} role="region" aria-label={t.home.reviewsRegion} tabIndex={0}
        className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 pb-3 pt-1" data-testid="carousel-reviews">
        {SAMPLE_REVIEWS.filter((r) => r.lang === lang).map((r) => (
          <article key={r.id} data-card className="soft-card w-[78%] max-w-[300px] shrink-0 snap-start rounded-[1.6rem] p-5 text-center sm:w-[260px]" data-testid={`card-review-${r.id}`}>
            <div className="flex justify-center gap-1 text-[hsl(var(--primary))]" role="img" aria-label={t.home.heartsLabel(r.hearts)}>
              {Array.from({ length: 5 }, (_, i) => <Heart key={i} className={`h-4 w-4 ${i < r.hearts ? "fill-current" : "opacity-30"}`} />)}
            </div>
            <p lang={r.lang} dir={r.lang === "ar" ? "rtl" : "ltr"} className="mt-3 text-sm leading-relaxed text-foreground/85">&ldquo;{r.text}&rdquo;</p>
            <p className="mt-3 text-sm font-bold text-[hsl(var(--wine))]">{t.home.reviewSample}</p>
            <p className="mt-2 rounded-full bg-secondary px-3 py-1.5 text-[11px] font-semibold leading-snug text-[hsl(var(--wine))]">{t.home.reviewBadge}</p>
          </article>
        ))}
      </div>
      <div className="mt-4 flex justify-center gap-2">
        <button type="button" onClick={() => go(-1)} aria-label={t.home.prev} data-testid="button-reviews-prev"
          className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"><ChevronLeft className="h-5 w-5 rtl:-scale-x-100" /></button>
        <button type="button" onClick={() => go(1)} aria-label={t.home.next} data-testid="button-reviews-next"
          className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"><ChevronRight className="h-5 w-5 rtl:-scale-x-100" /></button>
      </div>
    </div>
  );
}
