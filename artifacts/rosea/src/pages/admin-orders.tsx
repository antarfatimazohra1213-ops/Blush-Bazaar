import { useState } from "react";
import { Link } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import {
  useGetAdminOrders,
  updateAdminOrderStatus,
  type CustomerOrderStatusValue,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { formatDZD, usePageMeta } from "@/lib/format";

const STATUS_OPTIONS: CustomerOrderStatusValue[] = ["pending", "accepted", "rejected"];
const FILTER_OPTIONS: Array<CustomerOrderStatusValue | "all"> = ["all", ...STATUS_OPTIONS];

function adminErrorStatus(error: unknown): number {
  if (error && typeof error === "object" && "status" in error) {
    return Number(error.status) || 0;
  }
  return 0;
}

function adminErrorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("data" in error)) return "";
  const data = error.data;
  return data && typeof data === "object" && "error" in data && typeof data.error === "string"
    ? data.error
    : "";
}

function formatDate(value: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function AdminOrdersPage() {
  const { t, lang } = useI18n();
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<CustomerOrderStatusValue | "all">("all");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const params = { page, ...(status === "all" ? {} : { status }) };
  const query = useGetAdminOrders(params, {
    query: { enabled: isLoaded && Boolean(user) },
    request: { cache: "no-store" },
  });
  usePageMeta(t.meta.adminOrdersTitle, t.meta.adminOrdersDesc, t.meta.suffix);

  const changeStatus = async (id: string, next: CustomerOrderStatusValue) => {
    setBusyId(id);
    setActionError("");
    try {
      await updateAdminOrderStatus(id, { status: next });
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/orders"] });
    } catch {
      setActionError(t.orders.updateError);
    } finally {
      setBusyId("");
    }
  };

  if (!isLoaded || (user && query.isLoading)) {
    return <p className="mx-auto max-w-5xl px-5 py-16 text-center text-sm text-muted-foreground">{t.orders.loading}</p>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12">
        <section className="soft-card rounded-[1.8rem] p-7 text-center sm:p-10">
          <h1 className="text-4xl text-[hsl(var(--wine))]">{t.orders.ordersTitle}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.orders.signInRequired}</p>
          <Link href="/sign-in?next=%2Fadmin%2Forders" className="btn-rose mt-6 inline-flex rounded-full px-6 py-3 text-sm font-bold">
            {t.orders.signIn}
          </Link>
        </section>
      </div>
    );
  }

  if (query.error) {
    const message = adminErrorStatus(query.error) === 403
      ? t.orders.forbidden
      : adminErrorCode(query.error) === "admin_not_configured"
        ? t.reviews.adminNotConfigured
        : t.orders.loadError;
    return (
      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-4xl text-[hsl(var(--wine))]">{t.orders.ordersTitle}</h1>
          <button type="button" onClick={() => void signOut({ redirectUrl: "/" })}
            className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold">{t.orders.signOut}</button>
        </header>
        <div role="alert" className="soft-card mt-8 rounded-3xl p-7 text-center text-sm text-[hsl(var(--wine))]">
          {message}
          <button type="button" onClick={() => void query.refetch()}
            className="btn-outline mt-4 block rounded-full px-5 py-2 text-sm font-bold sm:mx-auto">
            {t.error.retry}
          </button>
        </div>
      </div>
    );
  }

  const result = query.data;
  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{t.orders.dashboardEyebrow}</p>
          <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.orders.ordersTitle}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.orders.ordersSubtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin" className="btn-outline rounded-full px-4 py-2.5 text-sm font-bold">{t.orders.backToDashboard}</Link>
          <button type="button" onClick={() => void signOut({ redirectUrl: "/" })}
            className="btn-outline rounded-full px-4 py-2.5 text-sm font-bold">{t.orders.signOut}</button>
        </div>
      </header>

      <section className="mt-7 flex flex-wrap items-center justify-between gap-4">
        <p className="text-lg font-bold text-[hsl(var(--wine))]" data-testid="admin-total-orders">
          {t.orders.totalOrders(result?.totalOrders ?? 0)}
        </p>
        <label className="flex items-center gap-2 text-sm font-bold text-[hsl(var(--wine))]">
          <span>{t.orders.updateStatus}</span>
          <select
            value={status}
            onChange={(event) => { setStatus(event.target.value as CustomerOrderStatusValue | "all"); setPage(1); }}
            className="h-11 rounded-full border border-input bg-card px-4 text-sm"
            aria-label={t.orders.allStatuses}
          >
            {FILTER_OPTIONS.map((option) => (
              <option key={option} value={option}>{option === "all" ? t.orders.allStatuses : t.orders[option]}</option>
            ))}
          </select>
        </label>
      </section>

      {actionError && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{actionError}</p>}
      {query.isFetching && !query.isLoading && <p role="status" className="mt-3 text-xs text-muted-foreground">{t.orders.loading}</p>}
      {result?.orders.length === 0 ? (
        <p className="soft-card mt-5 rounded-3xl p-8 text-center text-sm text-muted-foreground">{t.orders.noOrders}</p>
      ) : (
        <div className="mt-5 grid gap-4">
          {result?.orders.map((order) => (
            <article key={order.id} className="soft-card rounded-[1.6rem] p-5 sm:p-6" data-testid={`admin-order-${order.id}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="break-all text-sm font-bold text-[hsl(var(--wine))]">{t.orders.orderReference}: {order.reference}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t.orders.submitted}: {formatDate(order.createdAt, lang)}</p>
                </div>
                <span className="w-fit rounded-full bg-secondary px-4 py-1.5 text-xs font-bold text-[hsl(var(--wine))]">
                  {t.orders[order.status]}
                </span>
              </div>

              <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">{t.orders.customer}</dt><dd className="mt-0.5 font-semibold">{order.customerName}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{t.orders.phone}</dt><dd className="mt-0.5 font-semibold" dir="ltr">{order.customerPhone || t.orders.phoneNotProvided}</dd></div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t.orders.requestedEstimate}</dt>
                  <dd className="mt-0.5 font-semibold">{order.requestedTotalDzd === null ? t.cart.tbc : formatDZD(order.requestedTotalDzd, lang)}</dd>
                  <p className="mt-1 text-xs text-muted-foreground">{t.orders.estimateNote}</p>
                </div>
                {order.unpricedCount > 0 && (
                  <div><dt className="text-xs text-muted-foreground">{t.orders.knownSubtotal}</dt><dd className="mt-0.5 font-semibold">{formatDZD(order.knownSubtotalDzd, lang)}</dd><p className="mt-1 text-xs text-muted-foreground">{t.orders.unpricedPackages(order.unpricedCount)}</p></div>
                )}
              </dl>

              <section className="mt-5 border-t border-border pt-4">
                <h2 className="text-sm font-bold text-[hsl(var(--wine))]">{t.orders.lineItems}</h2>
                <div className="mt-3 grid gap-3">
                  {order.items.map((item, index) => (
                    <div key={`${item.gameSlug}-${index}`} className="rounded-2xl bg-background/70 p-4 text-sm">
                      <p className="font-bold">{item.gameName} · {item.itemLabel} × {item.quantity}</p>
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span>{t.orders.playerId}: <bdi dir="ltr">{item.playerId}</bdi></span>
                        {item.server && <span>{t.orders.server}: {item.server}</span>}
                        {item.platform && <span>{t.orders.platform}: {item.platform}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {order.note && <p className="mt-4 whitespace-pre-wrap break-words text-sm"><span className="font-bold">{t.orders.customerNote}: </span>{order.note}</p>}

              <div className="mt-5 border-t border-border pt-4">
                <p className="text-xs font-bold text-muted-foreground">{t.orders.updateStatus}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {STATUS_OPTIONS.map((option) => (
                    <button key={option} type="button" disabled={Boolean(busyId) || order.status === option}
                      onClick={() => void changeStatus(order.id, option)}
                      className={`rounded-full border px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${order.status === option ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"}`}>
                      {busyId === order.id ? t.orders.updating : t.orders[option]}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {result && result.totalPages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-4" aria-label={t.orders.ordersTitle}>
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-50">{t.orders.previous}</button>
          <span className="text-sm text-muted-foreground">{t.orders.page(result.page, result.totalPages)}</span>
          <button type="button" disabled={page >= result.totalPages} onClick={() => setPage((value) => value + 1)}
            className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-50">{t.orders.next}</button>
        </nav>
      )}
    </div>
  );
}
