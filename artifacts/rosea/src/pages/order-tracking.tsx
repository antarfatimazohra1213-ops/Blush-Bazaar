import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useGetCustomerOrderStatus } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { formatDZD, usePageMeta } from "@/lib/format";
import { buildOrderTrackingPath } from "@/lib/order-request";
import {
  readSavedOrderTrackingLinks,
  removeSavedOrderTrackingLink,
  type SavedOrderTrackingLink,
} from "@/lib/order-tracking";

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

function SavedOrderCard({
  entry,
  onRemove,
}: {
  entry: SavedOrderTrackingLink;
  onRemove: (reference: string) => void;
}) {
  const { t, lang } = useI18n();
  const query = useGetCustomerOrderStatus(entry.reference, {
    query: {
      enabled: entry.token.length >= 40,
      refetchInterval: 30_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
    request: {
      cache: "no-store",
      headers: { "X-Order-Access-Token": entry.token },
    },
  });
  const data = query.data;

  return (
    <article className="soft-card rounded-[1.6rem] p-5 sm:p-6" data-testid={`saved-order-${entry.reference}`}>
      {query.isLoading ? (
        <p className="text-sm text-muted-foreground">{t.orders.loading}</p>
      ) : query.error || !data ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p role="alert" className="text-sm text-[hsl(var(--wine))]">{t.orders.trackingLoadError}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void query.refetch()}
              className="btn-rose rounded-full px-4 py-2 text-xs font-bold">
              {t.error.retry}
            </button>
            <button type="button" onClick={() => onRemove(entry.reference)}
              className="btn-outline rounded-full px-4 py-2 text-xs font-bold">
              {t.orders.removeSavedOrder}
            </button>
          </div>
        </div>
      ) : (
        <>
          <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="break-all font-mono text-sm font-bold text-[hsl(var(--wine))]">
                {t.orders.orderReference}: <bdi dir="ltr">{data.reference}</bdi>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{t.orders.submitted}: {formatDate(data.createdAt, lang)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.orders.paymentMethod}: {data.paymentMethod ? t.checkout.paymentOptions[data.paymentMethod] : t.orders.paymentMethodNotRecorded}
              </p>
            </div>
            <span className={`w-fit rounded-full px-4 py-1.5 text-xs font-bold ${STATUS_STYLES[data.status]}`}>
              {t.orders[data.status]}
            </span>
          </header>

          <div className="mt-5 grid gap-3">
            {data.items.map((item, index) => (
              <section key={`${item.gameSlug}-${index}`} className="rounded-2xl bg-background/70 p-4 text-sm">
                <p className="font-bold">{lang === "ar" ? item.gameNameAr ?? item.gameName : item.gameName} · {lang === "ar" ? item.itemLabelAr ?? item.itemLabel : item.itemLabel} × <bdi>{item.quantity}</bdi></p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <span>{t.orders.playerId}: <bdi dir="ltr">{item.playerId}</bdi></span>
                  {item.server && <span>{t.orders.server}: {item.server}</span>}
                  {item.platform && <span>{t.orders.platform}: {item.platform}</span>}
                  <span>{t.orders.unitPrice}: {item.unitDzd === null ? t.price.onRequest : formatDZD(item.unitDzd, lang)}</span>
                  <span>{t.orders.lineTotal}: {item.lineTotalDzd === null ? t.price.onRequest : formatDZD(item.lineTotalDzd, lang)}</span>
                </div>
              </section>
            ))}
          </div>

          <section className="mt-4 border-t border-border pt-4">
            <h2 className="text-xs font-bold text-[hsl(var(--wine))]">{t.orders.statusHistory}</h2>
            <ol className="mt-2 flex flex-wrap gap-x-3 gap-y-2">
              {data.statusHistory.map((event, index) => (
                <li key={`${event.status}-${event.changedAt}-${index}`} className="flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-3 py-1 font-bold ${STATUS_STYLES[event.status]}`}>{t.orders[event.status]}</span>
                  <time dateTime={event.changedAt} className="text-muted-foreground">{formatDate(event.changedAt, lang)}</time>
                </li>
              ))}
            </ol>
          </section>

          {data.unpricedCount > 0 && (
            <p className="mt-4 text-xs text-muted-foreground">
              {t.orders.knownSubtotal}: {formatDZD(data.knownSubtotalDzd, lang)} · {t.orders.unpricedPackages(data.unpricedCount)}
            </p>
          )}
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs text-muted-foreground">{t.checkout.summary}</p>
              <p className="text-lg font-bold text-[hsl(var(--wine))]">
                {data.requestedTotalDzd === null ? t.cart.tbc : formatDZD(data.requestedTotalDzd, lang)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={buildOrderTrackingPath(entry.reference, entry.token)}
                className="btn-rose inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-bold">
                {t.orders.openOrder}
              </Link>
              <button type="button" onClick={() => onRemove(entry.reference)}
                className="btn-outline rounded-full px-4 py-2.5 text-xs font-bold">
                {t.orders.removeSavedOrder}
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}

export default function OrderTrackingPage() {
  const { t } = useI18n();
  const [savedLinks, setSavedLinks] = useState(() => readSavedOrderTrackingLinks());
  usePageMeta(t.meta.orderStatusTitle, t.meta.orderStatusDesc, t.meta.suffix);

  useEffect(() => {
    const refresh = () => setSavedLinks(readSavedOrderTrackingLinks());
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  const remove = (reference: string) => {
    setSavedLinks(removeSavedOrderTrackingLink(reference));
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <header className="text-center">
        <p className="eyebrow">{t.orders.trackingTitle}</p>
        <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.orders.trackingCenterTitle}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground">{t.orders.trackingCenterSubtitle}</p>
      </header>

      {savedLinks.length === 0 ? (
        <section className="soft-card mt-8 rounded-[1.8rem] p-8 text-center sm:p-10">
          <p className="text-sm text-muted-foreground">{t.orders.noSavedOrders}</p>
          <Link href="/games" className="btn-rose mt-5 inline-flex rounded-full px-6 py-3 text-sm font-bold">
            {t.cart.browse}
          </Link>
        </section>
      ) : (
        <div className="mt-8 grid gap-4">
          {savedLinks.map((entry) => (
            <SavedOrderCard key={entry.reference} entry={entry} onRemove={remove} />
          ))}
        </div>
      )}
    </div>
  );
}
