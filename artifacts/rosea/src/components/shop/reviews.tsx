import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Sparkle } from "./logo";
import { useI18n } from "@/lib/i18n";
import { getPublicReviews, type PublicReview } from "@/lib/reviews-api";

export function ReviewStars({ rating, label }: { rating: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-[hsl(var(--primary))]" role="img" aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={`h-4 w-4 ${i < rating ? "fill-current" : "opacity-30"}`} />
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: PublicReview }) {
  const { t, lang } = useI18n();
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", { dateStyle: "medium" })
    .format(new Date(review.createdAt));
  return (
    <article data-card data-scroll-reveal="pending" className="soft-card w-[82%] max-w-[320px] shrink-0 snap-start rounded-[1.6rem] p-5 sm:w-[280px]">
      <div className="flex items-center justify-between gap-3">
        <ReviewStars rating={review.rating} label={t.reviews.starsLabel(review.rating)} />
        <time dateTime={review.createdAt} className="text-xs text-muted-foreground">{date}</time>
      </div>
      <p lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="mt-3 min-h-16 text-sm leading-relaxed text-foreground/85">
        “{review.comment}”
      </p>
      <p className="mt-3 truncate text-sm font-bold text-[hsl(var(--wine))]">
        {review.name || t.reviews.anonymous}
      </p>
    </article>
  );
}

export function ReviewSummary({ averageRating, totalApproved }: { averageRating: number; totalApproved: number }) {
  const { t } = useI18n();
  return (
    <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-secondary/70 px-4 py-2 text-sm text-[hsl(var(--wine))]" data-testid="text-review-summary">
      <Star className="h-4 w-4 fill-current text-[hsl(var(--primary))]" aria-hidden="true" />
      <strong>{averageRating.toFixed(1)}</strong>
      <span>{t.reviews.outOfFive}</span>
      <span aria-hidden="true">·</span>
      <span>{t.reviews.approvedCount(totalApproved)}</span>
    </div>
  );
}

export function ApprovedReviews({ limit }: { limit?: number }) {
  const { t } = useI18n();
  const { data, isPending, isError } = useQuery({
    queryKey: ["public-reviews"],
    queryFn: getPublicReviews,
    staleTime: 30_000,
  });
  if (isPending) return <p role="status" aria-live="polite" className="flex items-center justify-center gap-2 py-8 text-center text-sm text-muted-foreground"><Sparkle className="loading-sparkle h-4 w-4 text-[hsl(var(--rose))]" />{t.reviews.loading}</p>;
  if (isError || !data) return <p className="py-8 text-center text-sm text-muted-foreground" role="status">{t.reviews.loadError}</p>;
  const reviews = limit ? data.reviews.slice(0, limit) : data.reviews;
  return (
    <>
      <div className="mb-5 text-center"><ReviewSummary averageRating={data.averageRating} totalApproved={data.totalApproved} /></div>
      {reviews.length === 0
        ? <p className="soft-card rounded-3xl p-8 text-center text-sm text-muted-foreground">{t.reviews.empty}</p>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="list-approved-reviews">
            {reviews.map((review) => <ReviewCard key={review.id} review={review} />)}
          </div>}
    </>
  );
}

export function ReviewsCarousel() {
  const { t, dir } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const { data, isPending, isError } = useQuery({
    queryKey: ["public-reviews"],
    queryFn: getPublicReviews,
    staleTime: 30_000,
  });
  const go = (step: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-card]");
    const w = (card?.offsetWidth ?? 260) + 16;
    // In RTL, "next" content lies to the left (negative scrollLeft).
    el.scrollBy({
      left: step * w * (dir === "rtl" ? -1 : 1),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };
  if (isPending) return <p role="status" aria-live="polite" className="flex items-center justify-center gap-2 py-8 text-center text-sm text-muted-foreground"><Sparkle className="loading-sparkle h-4 w-4 text-[hsl(var(--rose))]" />{t.reviews.loading}</p>;
  if (isError || !data) return <p className="py-8 text-center text-sm text-muted-foreground" role="status">{t.reviews.loadError}</p>;
  if (!data.reviews.length) {
    return (
      <>
        <div className="mb-4 text-center"><ReviewSummary averageRating={data.averageRating} totalApproved={data.totalApproved} /></div>
        <div className="soft-card rounded-[1.6rem] p-7 text-center text-sm text-muted-foreground">
          {t.reviews.empty}
          <p className="mt-2 text-xs">{t.reviews.moderationNote}</p>
        </div>
      </>
    );
  }
  return (
    <div className="relative">
      <div className="mb-4 text-center"><ReviewSummary averageRating={data.averageRating} totalApproved={data.totalApproved} /></div>
      <div ref={ref} role="region" aria-label={t.home.reviewsRegion} tabIndex={0}
        className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 pb-3 pt-1" data-testid="carousel-reviews">
        {data.reviews.map((review) => <ReviewCard key={review.id} review={review} />)}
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
