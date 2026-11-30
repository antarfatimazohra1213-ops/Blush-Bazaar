import { useState } from "react";
import { Link } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import {
  useGetAdminOrders,
  useGetAdminOrderEmailSettings,
  retryAdminOrderEmail,
  updateAdminOrderStatus,
  type CustomerOrderStatusValue,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { formatDZD, usePageMeta } from "@/lib/format";

const STATUS_OPTIONS: CustomerOrderStatusValue[] = ["pending", "accepted", "processing", "completed", "rejected"];
const FILTER_OPTIONS: Array<CustomerOrderStatusValue | "all"> = ["all", ...STATUS_OPTIONS];
const STATUS_STYLES: Record<CustomerOrderStatusValue, string> = {
  pending: "bg-secondary text-[hsl(var(--wine))]",
  accepted: "bg-rose-100 text-rose-900",
  processing: "bg-orange-100 text-orange-900",
  completed: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
};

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
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get("search")?.slice(0, 24) ?? "");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const [rejectionDrafts, setRejectionDrafts] = useState<Record<string, string>>({});
  const params = {
    page,
    ...(status === "all" ? {} : { status }),
    ...(search.trim() ? { search: search.trim() } : {}),
  };
  const query = useGetAdminOrders(params, {
    query: { enabled: isLoaded && Boolean(user) },
    request: { cache: "no-store" },
  });
  const emailSettings = useGetAdminOrderEmailSettings({
    query: { enabled: isLoaded && Boolean(user), retry: false },
    request: { cache: "no-store" },
  });
  usePageMeta(t.meta.adminOrdersTitle, t.meta.adminOrdersDesc, t.meta.suffix);

  const changeStatus = async (id: string, next: CustomerOrderStatusValue) => {
    setBusyId(id);
    setActionError("");
    try {
      await updateAdminOrderStatus(id, {
        status: next,
        ...(rejectionDrafts[id] === undefined ? {} : { rejectionReason: rejectionDrafts[id] }),
      });
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/orders"] });
      await queryClient.invalidateQueries({
        predicate: (query) => typeof query.queryKey[0] === "string"
          && query.queryKey[0].startsWith("/api/orders/"),
      });
      setRejectionDrafts((current) => {
        const nextDrafts = { ...current };
        delete nextDrafts[id];
        return nextDrafts;
      });
    } catch (error) {
      setActionError(adminErrorStatus(error) === 409
        ? t.orders.invalidTransition
        : t.orders.updateError);
    } finally {
      setBusyId("");
    }
  };

  const retryOrderEmail = async (id: string, event: "accepted" | "completed") => {
    setBusyId(id);
    setActionError("");
    try {
      await retryAdminOrderEmail(id, { event });
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/orders"] });
    } catch {
      setActionError(t.orders.orderEmailRetryError);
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
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <label className="flex flex-col gap-1 text-xs font-bold text-[hsl(var(--wine))]">
            <span>{t.orders.searchOrderId}</span>
            <input
              type="search"
              value={search}
              maxLength={24}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="CEL-…"
              className="h-11 rounded-full border border-input bg-card px-4 text-base font-normal sm:w-56 md:text-sm"
              aria-label={t.orders.searchOrderId}
              data-testid="input-search-order-id"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-[hsl(var(--wine))]">
            <span>{t.orders.allStatuses}</span>
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value as CustomerOrderStatusValue | "all"); setPage(1); }}
              className="h-11 rounded-full border border-input bg-card px-4 text-base font-normal md:text-sm"
              aria-label={t.orders.allStatuses}
            >
              {FILTER_OPTIONS.map((option) => (
                <option key={option} value={option}>{option === "all" ? t.orders.allStatuses : t.orders[option]}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {actionError && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{actionError}</p>}
      {query.isFetching && !query.isLoading && <p role="status" className="mt-3 text-xs text-muted-foreground">{t.orders.loading}</p>}
      {result?.orders.length === 0 ? (
        <p className="soft-card mt-5 rounded-3xl p-8 text-center text-sm text-muted-foreground">{search.trim() || status !== "all" ? t.orders.noSearchResults : t.orders.noOrders}</p>
      ) : (
        <div className="mt-5 grid gap-4">
          {result?.orders.map((order) => (
            <article key={order.id} className="soft-card rounded-[1.6rem] p-5 sm:p-6" data-testid={`admin-order-${order.id}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="break-all text-sm font-bold text-[hsl(var(--wine))]">{t.orders.orderReference}: {order.reference}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t.orders.submitted}: {formatDate(order.createdAt, lang)}</p>
                </div>
                <span className={`w-fit rounded-full px-4 py-1.5 text-xs font-bold ${STATUS_STYLES[order.status]}`}>
                  {t.orders[order.status]}
                </span>
              </div>

              <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">{t.orders.customer}</dt><dd className="mt-0.5 font-semibold">{order.customerName}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{t.orders.phone}</dt><dd className="mt-0.5 font-semibold" dir="ltr">{order.customerPhone || t.orders.phoneNotProvided}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{t.orders.email}</dt><dd className="mt-0.5 break-all font-semibold">{order.customerEmail || t.orders.emailNotProvided}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{t.orders.paymentMethod}</dt><dd className="mt-0.5 font-semibold">{order.paymentMethod ? t.checkout.paymentOptions[order.paymentMethod] : t.orders.paymentMethodNotRecorded}</dd></div>
                <div><dt className="text-xs text-muted-foreground">{t.orders.paymentTime}</dt><dd className="mt-0.5 font-semibold" dir="ltr">{order.paymentTime || "—"}</dd></div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t.orders.paymentProof}</dt>
                  <dd className="mt-0.5 font-semibold">
                    {order.paymentProofFileName ? (
                      <a href={`/api/admin/orders/${encodeURIComponent(order.id)}/payment-proof`} download
                        className="break-all text-[hsl(var(--rose))] underline" data-testid={`link-admin-payment-proof-${order.id}`}>
                        {order.paymentProofFileName}
                      </a>
                    ) : t.orders.paymentProofMissing}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t.orders.requestedEstimate}</dt>
                  <dd className="mt-0.5 font-semibold">{order.requestedTotalDzd === null ? t.cart.tbc : formatDZD(order.requestedTotalDzd, lang)}</dd>
                  <p className="mt-1 text-xs text-muted-foreground">{t.orders.estimateNote}</p>
                </div>
                {order.unpricedCount > 0 && (
                  <div><dt className="text-xs text-muted-foreground">{t.orders.knownSubtotal}</dt><dd className="mt-0.5 font-semibold">{formatDZD(order.knownSubtotalDzd, lang)}</dd><p className="mt-1 text-xs text-muted-foreground">{t.orders.unpricedPackages(order.unpricedCount)}</p></div>
                )}
              </dl>

              <section className="mt-5 rounded-2xl border border-border bg-background/60 p-4" aria-live="polite">
                <div className="space-y-3">
                  {[
                    { event: "accepted" as const, label: t.orders.acceptedEmail, status: order.acceptanceEmailStatus },
                    { event: "completed" as const, label: t.orders.completedEmail, status: order.completionEmailStatus },
                  ].map((email) => {
                    const reached = email.event === "accepted"
                      ? ["accepted", "processing", "completed"].includes(order.status)
                      : order.status === "completed";
                    const canRetry = reached && emailSettings.data?.enabled
                      && (email.status === "failed" || email.status === "not_configured");
                    return (
                      <div key={email.event} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs text-muted-foreground">{email.label}</p>
                          <p className="mt-1 text-sm font-semibold">{t.orders.emailDeliveryStatus[email.status]}</p>
                        </div>
                        {canRetry && (
                          <button type="button" disabled={Boolean(busyId)}
                            onClick={() => void retryOrderEmail(order.id, email.event)}
                            className="btn-outline inline-flex min-h-10 w-fit items-center justify-center rounded-full px-4 text-sm font-bold disabled:opacity-60"
                            data-testid={`button-retry-${email.event}-email-${order.id}`}>
                            {busyId === order.id ? t.orders.retryingOrderEmail : t.orders.retryOrderEmail}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="mt-5 border-t border-border pt-4">
                <h2 className="text-sm font-bold text-[hsl(var(--wine))]">{t.orders.lineItems}</h2>
                <div className="mt-3 grid gap-3">
                  {order.items.map((item, index) => (
                    <div key={`${item.gameSlug}-${index}`} className="rounded-2xl bg-background/70 p-4 text-sm">
                      <p className="font-bold">{lang === "ar" ? item.gameNameAr ?? item.gameName : item.gameName} · {lang === "ar" ? item.itemLabelAr ?? item.itemLabel : item.itemLabel} × {item.quantity}</p>
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span>{t.orders.playerId}: <bdi dir="ltr">{item.playerId}</bdi></span>
                        {item.server && <span>{t.orders.server}: {item.server}</span>}
                        {item.platform && <span>{t.orders.platform}: {item.platform}</span>}
                        <span>{t.orders.unitPrice}: {item.unitDzd === null ? t.price.onRequest : formatDZD(item.unitDzd, lang)}</span>
                        <span>{t.orders.lineTotal}: {item.lineTotalDzd === null ? t.price.onRequest : formatDZD(item.lineTotalDzd, lang)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-5 border-t border-border pt-4">
                <h2 className="text-sm font-bold text-[hsl(var(--wine))]">{t.orders.statusHistory}</h2>
                <ol className="mt-3 flex flex-wrap gap-x-3 gap-y-2">
                  {order.statusHistory.map((entry, index) => (
                    <li key={`${entry.status}-${entry.changedAt}-${index}`} className="flex items-center gap-2 text-xs">
                      <span className={`rounded-full px-3 py-1 font-bold ${STATUS_STYLES[entry.status]}`}>{t.orders[entry.status]}</span>
                      <time dateTime={entry.changedAt} className="text-muted-foreground">{formatDate(entry.changedAt, lang)}</time>
                    </li>
                  ))}
                </ol>
              </section>

              {order.note && <p className="mt-4 whitespace-pre-wrap break-words text-sm"><span className="font-bold">{t.orders.customerNote}: </span>{order.note}</p>}

              <div className="mt-5 border-t border-border pt-4">
                <label htmlFor={`rejection-reason-${order.id}`} className="text-xs font-bold text-muted-foreground">
                  {t.orders.rejectionReason}
                </label>
                <textarea id={`rejection-reason-${order.id}`}
                  value={rejectionDrafts[order.id] ?? order.rejectionReason ?? ""}
                  onChange={(event) => setRejectionDrafts((current) => ({ ...current, [order.id]: event.target.value }))}
                  maxLength={2000} rows={3} disabled={Boolean(busyId)}
                  className="form-input mt-2 resize-y"
                  aria-describedby={`rejection-help-${order.id}`} />
                <p id={`rejection-help-${order.id}`} className="mt-1 text-xs text-muted-foreground">{t.orders.rejectionReasonHelp}</p>
                <button type="button" disabled={Boolean(busyId) || rejectionDrafts[order.id] === undefined}
                  onClick={() => void changeStatus(order.id, order.status)}
                  className="btn-outline mb-4 mt-3 rounded-full px-4 py-2 text-xs font-bold disabled:opacity-60">
                  {busyId === order.id ? t.orders.updating : t.orders.saveRejectionReason}
                </button>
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
