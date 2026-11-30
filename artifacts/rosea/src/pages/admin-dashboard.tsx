import { Link } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { useGetAdminOrderSummary } from "@workspace/api-client-react";
import AdminOrderNotifications from "@/components/admin-order-notifications";
import AdminOrderEmailSettings from "@/components/admin-order-email-settings";
import AdminOrderPaymentSettings from "@/components/admin-order-payment-settings";
import AdminBanners from "@/components/banners/admin-banners";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";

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

export default function AdminDashboardPage() {
  const { t } = useI18n();
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();
  const query = useGetAdminOrderSummary({
    query: { enabled: isLoaded && Boolean(user) },
    request: { cache: "no-store" },
  });
  usePageMeta(t.meta.adminTitle, t.meta.adminDesc, t.meta.suffix);

  if (!isLoaded || (user && query.isLoading)) {
    return <p className="mx-auto max-w-5xl px-5 py-16 text-center text-sm text-muted-foreground">{t.orders.loading}</p>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12">
        <section className="soft-card rounded-[1.8rem] p-7 text-center sm:p-10">
          <p className="eyebrow">{t.orders.dashboardEyebrow}</p>
          <h1 className="mt-2 text-4xl text-[hsl(var(--wine))]">{t.orders.dashboardTitle}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.orders.signInRequired}</p>
          <Link href="/sign-in?next=%2Fadmin" className="btn-rose mt-6 inline-flex rounded-full px-6 py-3 text-sm font-bold">
            {t.orders.signIn}
          </Link>
        </section>
      </div>
    );
  }

  const forbidden = adminErrorStatus(query.error) === 403;
  const configured = adminErrorCode(query.error) === "admin_not_configured";

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{t.orders.dashboardEyebrow}</p>
          <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.orders.dashboardTitle}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.orders.dashboardSubtitle}</p>
        </div>
        <button type="button" onClick={() => void signOut({ redirectUrl: "/" })}
          className="btn-outline self-start rounded-full px-5 py-2.5 text-sm font-bold sm:self-auto">
          {t.orders.signOut}
        </button>
      </header>

      {query.error ? (
        <div role="alert" className="soft-card mt-8 rounded-3xl p-7 text-center text-sm text-[hsl(var(--wine))]">
          {forbidden ? t.orders.forbidden : configured ? t.reviews.adminNotConfigured : t.orders.loadError}
          <button type="button" onClick={() => void query.refetch()}
            className="btn-outline mt-4 block rounded-full px-5 py-2 text-sm font-bold sm:mx-auto">
            {t.error.retry}
          </button>
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <Link href="/admin/orders" className="soft-card rounded-3xl p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
              <p className="text-sm font-semibold text-muted-foreground">{t.orders.ordersLink}</p>
              <p className="mt-2 text-3xl font-bold text-[hsl(var(--wine))]" data-testid="admin-total-orders">
                {t.orders.totalOrders(query.data?.totalOrders ?? 0)}
              </p>
            </Link>
            <Link href="/admin/reviews" className="soft-card flex items-center justify-between gap-4 rounded-3xl p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
              <span className="text-lg font-bold text-[hsl(var(--wine))]">{t.orders.reviewsLink}</span>
              <span aria-hidden="true" className="text-2xl text-[hsl(var(--rose))]">→</span>
            </Link>
          </div>
          <AdminOrderNotifications />
          <AdminOrderEmailSettings />
          <AdminOrderPaymentSettings />
          <AdminBanners />
        </>
      )}
    </div>
  );
}
