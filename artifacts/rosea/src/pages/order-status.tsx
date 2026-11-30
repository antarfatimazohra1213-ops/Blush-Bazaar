import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useGetCustomerOrderStatus } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";

export default function OrderStatusPage({ reference }: { reference: string }) {
  const { t, lang } = useI18n();
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  usePageMeta(t.meta.orderStatusTitle, t.meta.orderStatusDesc, t.meta.suffix);

  useEffect(() => {
    const updateToken = () => setToken(window.location.hash.slice(1));
    window.addEventListener("hashchange", updateToken);
    return () => window.removeEventListener("hashchange", updateToken);
  }, []);

  const query = useGetCustomerOrderStatus(reference, {
    query: {
      enabled: token.length >= 40,
      refetchInterval: 5_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
    request: {
      cache: "no-store",
      headers: { "X-Order-Access-Token": token },
    },
  });

  const title = t.orders[query.data?.status ?? "pending"];
  const updatedAt = query.data?.updatedAt
    ? new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", { dateStyle: "medium", timeStyle: "short" }).format(new Date(query.data.updatedAt))
    : "";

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
            <p className="mt-6 text-xs font-semibold text-muted-foreground">{t.orders.updateStatus}</p>
            <span className="mt-2 inline-flex rounded-full bg-secondary px-5 py-2 text-lg font-bold text-[hsl(var(--wine))]">
              {title}
            </span>
            {query.data.status === "pending" && <p className="mt-4 text-sm text-muted-foreground">{t.orders.trackingPending}</p>}
            {updatedAt && <p className="mt-4 text-xs text-muted-foreground">{t.orders.trackingUpdated}: {updatedAt}</p>}
            <p className="mt-4 text-xs text-muted-foreground" role="status">
              {lang === "ar" ? "يتم تحديث الحالة تلقائيًا." : "This page checks for status updates automatically."}
            </p>
          </>
        ) : null}
      </section>

      <div className="mt-6 text-center">
        <Link href="/" className="btn-outline inline-flex rounded-full px-6 py-3 text-sm font-bold">{t.auth.backToStore}</Link>
      </div>
    </div>
  );
}
