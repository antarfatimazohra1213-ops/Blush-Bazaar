import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import { ReviewStars } from "@/components/shop/reviews";
import {
  deletePublishedReview,
  getAdminReviews,
  moderateReview,
  type AdminReview,
  type ReviewStatus,
} from "@/lib/reviews-api";

const STATUSES: ReviewStatus[] = ["pending", "approved", "rejected"];

export default function AdminReviewsPage() {
  const { t, lang } = useI18n();
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();
  const [status, setStatus] = useState<ReviewStatus>("pending");
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [issue, setIssue] = useState("");
  const [busyId, setBusyId] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  usePageMeta(t.meta.adminReviewsTitle, t.meta.adminReviewsDesc, t.meta.suffix);

  useEffect(() => {
    if (!isLoaded || !user) return;
    let current = true;
    setLoading(true);
    setError("");
    setIssue("");
    getAdminReviews(status)
      .then((response) => { if (current) setReviews(response.reviews); })
      .catch((cause: unknown) => {
        if (!current) return;
        const code = cause instanceof Error ? cause.message : "request_failed";
        setError(
          code === "forbidden" ? "forbidden"
            : code === "admin_not_configured" ? "not_configured"
              : "load_error",
        );
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [isLoaded, user?.id, status, refreshKey]);

  const act = async (review: AdminReview, action: "approve" | "reject" | "delete") => {
    if (action === "delete" && !window.confirm(t.reviews.confirmDelete)) return;
    setBusyId(`${review.id}:${action}`);
    setIssue("");
    try {
      if (action === "delete") await deletePublishedReview(review.id);
      else await moderateReview(review.id, action);
      setRefreshKey((value) => value + 1);
    } catch {
      setIssue(t.reviews.actionError);
    } finally {
      setBusyId("");
    }
  };

  const date = (value: string) => new Intl.DateTimeFormat(
    lang === "ar" ? "ar-DZ" : "en-DZ",
    { dateStyle: "medium", timeStyle: "short" },
  ).format(new Date(value));

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{t.reviews.manageNav}</p>
          <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.reviews.adminTitle}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.reviews.adminSubtitle}</p>
        </div>
        {user && (
          <div className="flex flex-wrap gap-2">
            <Link href="/admin" className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold">{t.orders.backToDashboard}</Link>
            <button type="button" onClick={() => void signOut({ redirectUrl: "/" })}
              className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold" data-testid="button-admin-signout">
              {t.reviews.adminSignOut}
            </button>
          </div>
        )}
      </header>

      {!isLoaded ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t.reviews.adminLoading}</p>
      ) : !user ? (
        <div className="soft-card mt-8 rounded-3xl p-7 text-center">
          <p className="text-sm text-muted-foreground">{t.reviews.adminSignInRequired}</p>
          <Link href="/sign-in?next=%2Fadmin%2Freviews" className="btn-rose mt-5 inline-flex rounded-full px-6 py-3 text-sm font-bold" data-testid="link-admin-signin">
            {t.reviews.adminSignIn}
          </Link>
        </div>
      ) : error ? (
        <div role="alert" className="soft-card mt-8 rounded-3xl p-7 text-center text-sm text-[hsl(var(--wine))]">
          {error === "forbidden" ? t.reviews.adminForbidden
            : error === "not_configured" ? t.reviews.adminNotConfigured
              : t.reviews.adminLoadError}
          <button type="button" onClick={() => setRefreshKey((value) => value + 1)}
            className="btn-outline mt-4 block rounded-full px-5 py-2 text-sm font-bold sm:mx-auto">
            {t.error.retry}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label={t.reviews.adminTitle}>
            {STATUSES.map((item) => (
              <button key={item} type="button" role="tab" aria-selected={status === item}
                onClick={() => setStatus(item)}
                className={`rounded-full border px-5 py-2.5 text-sm font-bold transition ${status === item ? "border-transparent bg-primary text-[hsl(var(--primary-foreground))]" : "border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"}`}
                data-testid={`tab-reviews-${item}`}>
                {t.reviews[item]}
              </button>
            ))}
          </div>
          {issue && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{issue}</p>}
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t.reviews.loading}</p>
          ) : reviews.length === 0 ? (
            <p className="soft-card mt-5 rounded-3xl p-8 text-center text-sm text-muted-foreground">{t.reviews.adminEmpty}</p>
          ) : (
            <div className="mt-5 grid gap-4">
              {reviews.map((review) => (
                <article key={review.id} className="soft-card rounded-[1.6rem] p-5 sm:p-6" data-testid={`admin-review-${review.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <ReviewStars rating={review.rating} label={t.reviews.starsLabel(review.rating)} />
                    <time dateTime={review.createdAt} className="text-xs text-muted-foreground">
                      {t.reviews.submittedDate}: {date(review.createdAt)}
                    </time>
                  </div>
                  <p dir={lang === "ar" ? "rtl" : "ltr"} className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90">{review.comment}</p>
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                    <span>{t.reviews.nameLabel}: {review.name || t.reviews.anonymous}</span>
                    {review.orderReference && <span>{t.reviews.orderReferenceLabel}: {review.orderReference}</span>}
                  </div>
                  {status === "pending" && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button type="button" disabled={Boolean(busyId)} onClick={() => void act(review, "approve")}
                        className="btn-rose rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-60" data-testid={`button-approve-${review.id}`}>
                        {busyId === `${review.id}:approve` ? t.reviews.working : t.reviews.approve}
                      </button>
                      <button type="button" disabled={Boolean(busyId)} onClick={() => void act(review, "reject")}
                        className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-60" data-testid={`button-reject-${review.id}`}>
                        {busyId === `${review.id}:reject` ? t.reviews.working : t.reviews.reject}
                      </button>
                    </div>
                  )}
                  {status === "approved" && (
                    <button type="button" disabled={Boolean(busyId)} onClick={() => void act(review, "delete")}
                      className="btn-outline mt-5 rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-60" data-testid={`button-delete-${review.id}`}>
                      {busyId === `${review.id}:delete` ? t.reviews.working : t.reviews.delete}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
