import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { submitCustomerReview } from "@/lib/reviews-api";

export function ReviewForm() {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await submitCustomerReview({ rating, comment, name, orderReference, website });
      setSubmitted(true);
      setComment("");
      setName("");
      setOrderReference("");
      setWebsite("");
      void queryClient.invalidateQueries({ queryKey: ["public-reviews"] });
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "request_failed";
      setError(
        code === "duplicate_review" ? t.reviews.duplicateError
          : code === "rate_limited" ? t.reviews.rateLimitError
            : code === "invalid_review" ? t.reviews.validationError
              : t.reviews.submitError,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="soft-card rounded-[1.8rem] p-5 sm:p-7" data-testid="form-review">
      <h2 className="text-2xl text-[hsl(var(--wine))]">{t.reviews.formTitle}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t.reviews.formSubtitle}</p>

      {submitted && (
        <div role="status" aria-live="polite" className="mt-5 rounded-2xl border border-border bg-secondary/70 p-4 text-sm text-[hsl(var(--wine))]">
          <strong>{t.reviews.submittedTitle}</strong>
          <p className="mt-1">{t.reviews.submittedBody}</p>
        </div>
      )}
      {error && <p role="alert" className="mt-5 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-bold text-[hsl(var(--wine))]">{t.reviews.ratingLabel}</legend>
        <div className="flex items-center gap-1" role="radiogroup" aria-label={t.reviews.ratingLabel} dir="ltr">
          {Array.from({ length: 5 }, (_, index) => {
            const value = index + 1;
            return (
              <button key={value} type="button" role="radio" aria-checked={rating === value}
                aria-label={t.reviews.starsLabel(value)} onClick={() => setRating(value)}
                className="rounded-full p-2 text-[hsl(var(--primary))] outline-none transition hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
                data-testid={`button-review-rating-${value}`}>
                <Star className={`h-6 w-6 ${value <= rating ? "fill-current" : "opacity-35"}`} />
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4">
        <label htmlFor="review-comment" className="mb-2 block text-sm font-bold text-[hsl(var(--wine))]">{t.reviews.commentLabel}</label>
        <textarea id="review-comment" value={comment} onChange={(event) => setComment(event.target.value)}
          required minLength={5} maxLength={1600} rows={5} dir={lang === "ar" ? "rtl" : "ltr"}
          placeholder={t.reviews.commentPlaceholder} data-testid="input-review-comment"
          className="w-full resize-y rounded-2xl border border-input bg-card px-4 py-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-[hsl(var(--rose))]" />
        <p className="mt-1 text-end text-xs text-muted-foreground" dir="ltr">{comment.length}/1600</p>
      </div>

      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="review-name" className="mb-2 block text-sm font-bold text-[hsl(var(--wine))]">
            {t.reviews.nameLabel} <span className="font-normal text-muted-foreground">{t.reviews.optional}</span>
          </label>
          <input id="review-name" value={name} onChange={(event) => setName(event.target.value)}
            maxLength={80} autoComplete="name" placeholder={t.reviews.namePlaceholder}
            data-testid="input-review-name"
            className="h-12 w-full rounded-full border border-input bg-card px-4 text-sm outline-none transition placeholder:text-muted-foreground focus:border-[hsl(var(--rose))]" />
        </div>
        <div>
          <label htmlFor="review-order-reference" className="mb-2 block text-sm font-bold text-[hsl(var(--wine))]">
            {t.reviews.orderReferenceLabel} <span className="font-normal text-muted-foreground">{t.reviews.optional}</span>
          </label>
          <input id="review-order-reference" value={orderReference} onChange={(event) => setOrderReference(event.target.value)}
            maxLength={80} placeholder={t.reviews.orderReferencePlaceholder}
            data-testid="input-review-order-reference"
            className="h-12 w-full rounded-full border border-input bg-card px-4 text-sm outline-none transition placeholder:text-muted-foreground focus:border-[hsl(var(--rose))]" />
        </div>
      </div>

      <div className="absolute -start-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="review-website">Website</label>
        <input id="review-website" name="website" tabIndex={-1} autoComplete="off"
          value={website} onChange={(event) => setWebsite(event.target.value)} />
      </div>

      <button type="submit" disabled={busy} className="btn-rose mt-6 w-full rounded-full px-6 py-3.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60" data-testid="button-submit-review">
        {busy ? t.reviews.submitting : t.reviews.submit}
      </button>
      <p className="mt-3 text-center text-xs text-muted-foreground">{t.reviews.moderationNote}</p>
    </form>
  );
}
