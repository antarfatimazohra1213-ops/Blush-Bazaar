import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useReducedMotion } from "framer-motion";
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

function ReviewCard({ review, floatDelay = 0 }: { review: PublicReview; floatDelay?: number }) {
  const { t, lang } = useI18n();
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", { dateStyle: "medium" })
    .format(new Date(review.createdAt));
  return (
    <article
      data-card
      dir={lang === "ar" ? "rtl" : "ltr"}
      style={{ animationDelay: `${floatDelay}s` }}
      className="review-card-float soft-card w-[min(82vw,320px)] max-w-[320px] shrink-0 snap-start rounded-[1.6rem] p-5 sm:w-[280px]"
    >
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
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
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
            {reviews.map((review, index) => <ReviewCard key={review.id} review={review} floatDelay={index * -0.9} />)}
          </div>}
    </>
  );
}

export function ReviewsCarousel() {
  const { t, dir } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const indexRef = useRef(0);
  const autoplayDirection = useRef<1 | -1>(1);
  const goRef = useRef<(step: 1 | -1) => void>(() => undefined);
  const [paused, setPaused] = useState(false);
  const pointerInside = useRef(false);
  const focusInside = useRef(false);
  const reducedMotion = useReducedMotion();
  const { data, isPending, isError } = useQuery({
    queryKey: ["public-reviews"],
    queryFn: getPublicReviews,
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const carouselReviews = data?.reviews.slice(0, 12) ?? [];

  useEffect(() => {
    const viewport = ref.current;
    if (!viewport || carouselReviews.length < 2 || paused || reducedMotion) return;

    const timer = window.setInterval(() => {
      if (indexRef.current >= carouselReviews.length - 1) autoplayDirection.current = -1;
      else if (indexRef.current <= 0) autoplayDirection.current = 1;
      goRef.current(autoplayDirection.current);
    }, 4_800);
    return () => window.clearInterval(timer);
  }, [carouselReviews.length, paused, reducedMotion]);

  useEffect(() => {
    indexRef.current = 0;
    autoplayDirection.current = 1;
    ref.current?.scrollTo({ left: 0, behavior: "auto" });
  }, [carouselReviews.length, dir]);

  const setInteractionPause = () => setPaused(pointerInside.current || focusInside.current);
  const go = (step: 1 | -1) => {
    const el = ref.current;
    if (!el || !carouselReviews.length) return;
    const nextIndex = Math.max(0, Math.min(carouselReviews.length - 1, indexRef.current + step));
    const target = el.querySelectorAll<HTMLElement>("[data-card]")[nextIndex];
    if (!target || nextIndex === indexRef.current) return;
    indexRef.current = nextIndex;
    autoplayDirection.current = step;
    target.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "center",
    });
  };
  goRef.current = go;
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
    <div
      className="relative"
      onPointerEnter={() => {
        pointerInside.current = true;
        setInteractionPause();
      }}
      onPointerLeave={() => {
        pointerInside.current = false;
        setInteractionPause();
      }}
      onFocusCapture={() => {
        focusInside.current = true;
        setInteractionPause();
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          focusInside.current = false;
          setInteractionPause();
        }
      }}
    >
      <div className="mb-4 text-center"><ReviewSummary averageRating={data.averageRating} totalApproved={data.totalApproved} /></div>
      <div
        ref={ref}
        role="region"
        aria-label={t.home.reviewsRegion}
        aria-live="off"
        tabIndex={0}
        dir={dir}
        onScroll={() => {
          const el = ref.current;
          if (!el) return;
          const cards = Array.from(el.querySelectorAll<HTMLElement>("[data-card]"));
          if (!cards.length) return;
          const center = el.getBoundingClientRect().left + el.clientWidth / 2;
          indexRef.current = cards.reduce((closestIndex, card, index) => {
            const closest = cards[closestIndex];
            const distance = Math.abs(card.getBoundingClientRect().left + card.offsetWidth / 2 - center);
            const closestDistance = Math.abs(closest.getBoundingClientRect().left + closest.offsetWidth / 2 - center);
            return distance < closestDistance ? index : closestIndex;
          }, 0);
        }}
        className={`no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 pb-3 pt-1 ${carouselReviews.length === 1 ? "justify-center" : ""}`}
        data-testid="carousel-reviews"
      >
        {carouselReviews.map((review, index) => (
          <ReviewCard key={review.id} review={review} floatDelay={index * -0.9} />
        ))}
      </div>
      {carouselReviews.length > 1 && (
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" onClick={() => go(-1)} aria-label={t.home.prev} data-testid="button-reviews-prev"
            className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"><ChevronLeft className="h-5 w-5 rtl:-scale-x-100" /></button>
          <button type="button" onClick={() => go(1)} aria-label={t.home.next} data-testid="button-reviews-next"
            className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"><ChevronRight className="h-5 w-5 rtl:-scale-x-100" /></button>
        </div>
      )}
    </div>
  );
}
