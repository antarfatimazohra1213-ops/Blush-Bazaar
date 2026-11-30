import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useGetCustomerOrderStatus } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { formatDZD, usePageMeta } from "@/lib/format";
import { buildOrderTrackingPath } from "@/lib/order-request";
import { saveOrderTrackingLink } from "@/lib/order-tracking";
import { useOrderStatusNotice } from "@/hooks/use-order-status-notice";

const STATUS_STYLES = {
  pending: "bg-secondary text-[hsl(var(--wine))]",
  accepted: "bg-rose-100 text-rose-900",
  processing: "bg-orange-100 text-orange-900",
  completed: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
} as const;

function formatDate(value: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function OrderStatusPage({ reference }: { reference: string }) {
  const { t, lang } = useI18n();
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  const [copyResult, setCopyResult] = useState<"idle" | "ok" | "error">("idle");
  usePageMeta(t.meta.orderStatusTitle, t.meta.orderStatusDesc, t.meta.suffix);

  useEffect(() => {
    const updateToken = () => setToken(window.location.hash.slice(1));
    window.addEventListener("hashchange", updateToken);
    return () => window.removeEventListener("hashchange", updateToken);
  }, []);
  useEffect(() => {
    if (token.length >= 40) saveOrderTrackingLink(reference, token);
  }, [reference, token]);

  const query = useGetCustomerOrderStatus(reference, {
    query: {
      enabled: token.length >= 40,
      refetchInterval: 2_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
    request: {
      cache: "no-store",
      headers: { "X-Order-Access-Token": token },
    },
  });

  const title = t.orders[query.data?.status ?? "pending"];
  useOrderStatusNotice(query.data?.reference, query.data?.status);
  const updatedAt = query.data?.updatedAt
    ? formatDate(query.data.updatedAt, lang)
    : "";
  const copyPrivateLink = async () => {
    if (!token) return;
    const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
    const relativePath = buildOrderTrackingPath(reference, token);
    const privateUrl = new URL(`${basePath}${relativePath}`, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(privateUrl);
      setCopyResult("ok");
    } catch {
      setCopyResult("error");
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
      <header className="text-center">
        <p className="eyebrow">{t.orders.trackingTitle}</p>
        <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.orders.trackingTitle}</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">{t.orders.trackingSubtitle}</p>
      </header>

      <section className="soft-card mt-8 rounded-[1.8rem] p-6 text-center sm:p-9" aria-live="polite">
        {!token || token.length < 40 ? (
          <p role="alert" className="text-sm text-[hsl(var(--wine))]">{t.orders.trackingMissingToken}</p>
        ) : query.isLoading ? (
          <p className="text-sm text-muted-foreground">{t.orders.loading}</p>
        ) : query.error ? (
          <p role="alert" className="text-sm text-[hsl(var(--wine))]">{t.orders.trackingLoadError}</p>
        ) : query.data ? (
          <>
            <p className="text-xs font-semibold text-muted-foreground">{t.orders.referenceLabel}</p>
            <p className="mt-1 break-all font-mono text-sm">{query.data.reference}</p>
            <p className="mt-5 text-xs font-semibold text-muted-foreground">{t.orders.submitted}</p>
            <p className="mt-1 text-sm font-semibold">{formatDate(query.data.createdAt, lang)}</p>
            <p className="mt-5 text-xs font-semibold text-muted-foreground">{t.orders.paymentMethod}</p>
            <p className="mt-1 text-sm font-semibold">
              {query.data.paymentMethod ? t.checkout.paymentOptions[query.data.paymentMethod] : t.orders.paymentMethodNotRecorded}
            </p>
            <p className="mt-4 text-xs font-semibold text-muted-foreground">{t.orders.paymentTime}</p>
            <p className="mt-1 text-sm font-semibold" dir="ltr">{query.data.paymentTime || "—"}</p>
            <p className="mt-4 text-xs font-semibold text-muted-foreground">{t.orders.paymentProof}</p>
            <p className="mt-1 text-sm font-semibold">
              {query.data.hasPaymentProof ? t.orders.paymentProofReceived : t.orders.paymentProofMissing}
            </p>
            <p className="mt-6 text-xs font-semibold text-muted-foreground">{t.orders.updateStatus}</p>
            <span className={`mt-2 inline-flex rounded-full px-5 py-2 text-lg font-bold ${STATUS_STYLES[query.data.status]}`}>
              {title}
            </span>
            {query.data.status === "pending" && <p className="mt-4 text-sm text-muted-foreground">{t.orders.trackingPending}</p>}
            {query.data.status === "rejected" && query.data.rejectionReason && (
              <div role="status" className="mt-4 rounded-2xl bg-red-50 p-4 text-start text-sm text-red-900">
                <p className="font-bold">{t.orders.rejectionReason}</p>
                <p className="mt-1 whitespace-pre-wrap break-words" dir="auto">{query.data.rejectionReason}</p>
              </div>
            )}
            {updatedAt && <p className="mt-4 text-xs text-muted-foreground">{t.orders.trackingUpdated}: {updatedAt}</p>}
            <section className="mt-7 border-t border-border pt-5 text-start">
              <h2 className="text-lg font-bold text-[hsl(var(--wine))]">{t.orders.lineItems}</h2>
              <div className="mt-3 grid gap-3">
                {query.data.items.map((item, index) => (
                  <article key={`${item.gameSlug}-${index}`} className="rounded-2xl bg-background/70 p-4 text-sm">
                    <p className="font-bold">{lang === "ar" ? item.gameNameAr ?? item.gameName : item.gameName} · {lang === "ar" ? item.itemLabelAr ?? item.itemLabel : item.itemLabel} × <bdi>{item.quantity}</bdi></p>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div><dt className="text-muted-foreground">{t.orders.playerId}</dt><dd className="font-semibold" dir="ltr">{item.playerId}</dd></div>
                      {item.server && <div><dt className="text-muted-foreground">{t.orders.server}</dt><dd className="font-semibold">{item.server}</dd></div>}
                      {item.platform && <div><dt className="text-muted-foreground">{t.orders.platform}</dt><dd className="font-semibold">{item.platform}</dd></div>}
                      <div><dt className="text-muted-foreground">{t.orders.unitPrice}</dt><dd className="font-semibold">{item.unitDzd === null ? t.price.onRequest : formatDZD(item.unitDzd, lang)}</dd></div>
                      <div><dt className="text-muted-foreground">{t.orders.lineTotal}</dt><dd className="font-semibold">{item.lineTotalDzd === null ? t.price.onRequest : formatDZD(item.lineTotalDzd, lang)}</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
              {query.data.unpricedCount > 0 && (
                <p className="mt-4 text-xs text-muted-foreground">
                  {t.orders.knownSubtotal}: {formatDZD(query.data.knownSubtotalDzd, lang)} · {t.orders.unpricedPackages(query.data.unpricedCount)}
                </p>
              )}
              <div className="mt-4 rounded-2xl bg-secondary/70 p-4">
                <p className="text-xs font-semibold text-muted-foreground">{t.checkout.summary}</p>
                <p className="mt-1 text-xl font-bold text-[hsl(var(--wine))]">
                  {query.data.requestedTotalDzd === null ? t.cart.tbc : formatDZD(query.data.requestedTotalDzd, lang)}
                </p>
                {query.data.requestedTotalDzd === null && <p className="mt-1 text-xs text-muted-foreground">{t.orders.estimateNote}</p>}
              </div>
            </section>
            <section className="mt-6 border-t border-border pt-5 text-start">
              <h2 className="text-sm font-bold text-[hsl(var(--wine))]">{t.orders.statusHistory}</h2>
              <ol className="mt-3 grid gap-2">
                {query.data.statusHistory.map((event, index) => (
                  <li key={`${event.status}-${event.changedAt}-${index}`} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-3 py-1 font-bold ${STATUS_STYLES[event.status]}`}>{t.orders[event.status]}</span>
                    <time dateTime={event.changedAt} className="text-muted-foreground">{formatDate(event.changedAt, lang)}</time>
                  </li>
                ))}
              </ol>
            </section>
            <p className="mt-5 text-xs text-muted-foreground" role="status">{t.orders.autoRefresh}</p>
            <p className="mt-2 text-xs text-muted-foreground">{t.orders.linkSaved}</p>
            <button type="button" onClick={() => void copyPrivateLink()}
              className="btn-outline mt-4 rounded-full px-5 py-2.5 text-sm font-bold" data-testid="button-copy-private-tracking-link">
              {t.orders.copyTrackingLink}
            </button>
            {copyResult !== "idle" && (
              <p className={`mt-2 text-xs ${copyResult === "ok" ? "text-emerald-700" : "text-destructive"}`} role="status">
                {copyResult === "ok" ? t.orders.trackingLinkCopied : t.orders.trackingLinkCopyError}
              </p>
            )}
          </>
        ) : null}
      </section>

      <div className="mt-6 text-center">
        <Link href="/order-tracking" className="btn-outline me-2 inline-flex rounded-full px-6 py-3 text-sm font-bold">{t.orders.trackingCenterLink}</Link>
        <Link href="/" className="btn-outline inline-flex rounded-full px-6 py-3 text-sm font-bold">{t.auth.backToStore}</Link>
      </div>
    </div>
  );
}
