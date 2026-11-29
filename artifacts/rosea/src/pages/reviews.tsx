import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import { ReviewForm } from "@/components/shop/review-form";
import { ApprovedReviews } from "@/components/shop/reviews";

export default function ReviewsPage() {
  const { t } = useI18n();
  usePageMeta(t.meta.reviewsTitle, t.meta.reviewsDesc, t.meta.suffix);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <header className="mx-auto max-w-2xl text-center">
        <p className="eyebrow">{t.reviews.nav}</p>
        <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.reviews.pageTitle}</h1>
        <p className="mt-3 text-sm text-muted-foreground sm:text-base">{t.reviews.pageSubtitle}</p>
      </header>
      <section className="mt-8" aria-label={t.reviews.pageTitle}>
        <ApprovedReviews />
      </section>
      <section className="mx-auto mt-10 max-w-2xl">
        <ReviewForm />
      </section>
    </div>
  );
}
