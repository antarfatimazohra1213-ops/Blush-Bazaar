import { useState } from "react";
import { Bell, Check } from "lucide-react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  markAdminOrderNotificationRead,
  useGetAdminOrderNotifications,
} from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { formatDZD } from "@/lib/format";

function formatDate(value: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function AdminOrderNotifications() {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const query = useGetAdminOrderNotifications({
    query: { refetchInterval: 10_000, refetchOnWindowFocus: true },
    request: { cache: "no-store" },
  });
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState(false);

  const markRead = async (id: string) => {
    if (busyId === id) return;
    setBusyId(id);
    setActionError(false);
    try {
      await markAdminOrderNotificationRead(id);
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/order-notifications"] });
    } catch {
      setActionError(true);
    } finally {
      setBusyId("");
    }
  };

  return (
    <section className="soft-card mt-5 rounded-3xl p-5 sm:p-6" aria-labelledby="admin-order-notifications-title">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-[hsl(var(--wine))]">
            <Bell className="h-5 w-5" />
            {!!query.data?.unreadCount && (
              <span className="absolute -end-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-[hsl(var(--rose))] px-1 text-[10px] font-bold text-white" data-testid="admin-order-notification-count">
                {query.data.unreadCount > 99 ? "99+" : query.data.unreadCount}
              </span>
            )}
          </span>
          <div>
            <h2 id="admin-order-notifications-title" className="text-lg font-bold text-[hsl(var(--wine))]">
              {t.orders.newOrderNotifications}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t.orders.unreadNotifications(query.data?.unreadCount ?? 0)}
            </p>
          </div>
        </div>
        {query.isFetching && <span role="status" className="text-xs text-muted-foreground">{t.orders.loading}</span>}
      </div>

      {query.error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">{t.orders.loadError}</p>
      ) : query.data?.notifications.length ? (
        <ul className="mt-4 grid max-h-[28rem] gap-3 overflow-y-auto">
          {query.data.notifications.map((notification) => (
            <li key={notification.id} className={`rounded-2xl border p-4 ${notification.readAt ? "border-border bg-background/60" : "border-[hsl(var(--rose))] bg-secondary/60"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-all text-sm font-bold text-[hsl(var(--wine))]">
                    {t.orders.orderReference}: {notification.reference}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {notification.customerName} · {formatDate(notification.createdAt, lang)}
                  </p>
                </div>
                {!notification.readAt && (
                  <button type="button" disabled={busyId === notification.id} onClick={() => void markRead(notification.id)}
                    className="btn-outline inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold disabled:opacity-60">
                    <Check className="h-3.5 w-3.5" />{t.orders.markNotificationRead}
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs">
                {notification.items.map((item) => (
                  `${lang === "ar" ? item.gameNameAr ?? item.gameName : item.gameName} × ${item.quantity}`
                )).join(" · ")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.orders.paymentMethod}: {notification.paymentMethod ? t.checkout.paymentOptions[notification.paymentMethod] : t.orders.paymentMethodNotRecorded}
                {" · "}
                {t.orders.requestedEstimate}: {notification.requestedTotalDzd === null ? t.cart.tbc : formatDZD(notification.requestedTotalDzd, lang)}
              </p>
              <Link href={`/admin/orders?search=${encodeURIComponent(notification.reference)}`}
                onClick={() => { if (!notification.readAt) void markRead(notification.id); }}
                className="mt-3 inline-flex text-sm font-bold text-[hsl(var(--rose))]">
                {t.orders.ordersLink} →
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{t.orders.noNotifications}</p>
      )}
      {actionError && <p role="alert" className="mt-3 text-xs text-destructive">{t.orders.updateError}</p>}
    </section>
  );
}
