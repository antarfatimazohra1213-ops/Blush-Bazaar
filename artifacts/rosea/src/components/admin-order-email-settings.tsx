import { useGetAdminOrderEmailSettings } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";

export default function AdminOrderEmailSettings() {
  const { t } = useI18n();
  const query = useGetAdminOrderEmailSettings({
    query: { retry: false },
    request: { cache: "no-store" },
  });

  return (
    <section className="soft-card mt-5 rounded-3xl p-5 sm:p-6" aria-live="polite">
      <h2 className="text-lg font-bold text-[hsl(var(--wine))]">{t.orders.orderEmailSettings}</h2>
      {query.isLoading ? (
        <p className="mt-2 text-sm text-muted-foreground">{t.orders.loading}</p>
      ) : query.data?.enabled ? (
        <p className="mt-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {t.orders.orderEmailEnabled}
        </p>
      ) : (
        <p className="mt-2 rounded-2xl bg-secondary px-4 py-3 text-sm text-[hsl(var(--wine))]">
          {t.orders.orderEmailAwaitingConfiguration}
        </p>
      )}
    </section>
  );
}
