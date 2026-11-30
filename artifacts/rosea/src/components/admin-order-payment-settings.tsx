import { useEffect, useState, type FormEvent } from "react";
import { Copy } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  updateAdminOrderPaymentMethod,
  useGetAdminOrderPaymentMethods,
  type OrderPaymentMethodValue,
} from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";

type EditableMethod = "baridimob" | "ccp";
type PaymentForm = Record<EditableMethod, { accountDetails: string; instructions: string }>;
const METHODS: EditableMethod[] = ["baridimob", "ccp"];

export default function AdminOrderPaymentSettings() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const query = useGetAdminOrderPaymentMethods({
    query: {},
    request: { cache: "no-store" },
  });
  const [form, setForm] = useState<PaymentForm>({
    baridimob: { accountDetails: "", instructions: "" },
    ccp: { accountDetails: "", instructions: "" },
  });
  const [saving, setSaving] = useState<EditableMethod | "">("");
  const [saved, setSaved] = useState<EditableMethod | "">("");
  const [error, setError] = useState("");
  const [binanceCopied, setBinanceCopied] = useState(false);

  useEffect(() => {
    const methods = query.data?.methods;
    if (!methods) return;
    setForm({
      baridimob: {
        accountDetails: methods.find((entry) => entry.method === "baridimob")?.accountDetails ?? "",
        instructions: methods.find((entry) => entry.method === "baridimob")?.instructions ?? "",
      },
      ccp: {
        accountDetails: methods.find((entry) => entry.method === "ccp")?.accountDetails ?? "",
        instructions: methods.find((entry) => entry.method === "ccp")?.instructions ?? "",
      },
    });
  }, [query.dataUpdatedAt]);

  const updateField = (method: EditableMethod, key: "accountDetails" | "instructions", value: string) => {
    setForm((current) => ({ ...current, [method]: { ...current[method], [key]: value } }));
    setSaved("");
    setError("");
  };

  const saveMethod = async (event: FormEvent<HTMLFormElement>, method: EditableMethod) => {
    event.preventDefault();
    if (saving) return;
    setSaving(method);
    setSaved("");
    setError("");
    try {
      await updateAdminOrderPaymentMethod(method as OrderPaymentMethodValue, form[method]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/order-payment-methods"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/order-payment-methods"] }),
      ]);
      setSaved(method);
    } catch {
      setError(t.orders.paymentSettingsError);
    } finally {
      setSaving("");
    }
  };

  const binance = query.data?.methods.find((entry) => entry.method === "binance");
  const copyBinanceId = async () => {
    if (!binance?.accountDetails) return;
    try {
      await navigator.clipboard.writeText(binance.accountDetails);
      setBinanceCopied(true);
    } catch {
      setError(t.checkout.paymentDetailsCopyFailed);
    }
  };

  return (
    <section className="soft-card mt-5 rounded-3xl p-5 sm:p-6" aria-labelledby="admin-order-payment-settings-title">
      <header>
        <h2 id="admin-order-payment-settings-title" className="text-lg font-bold text-[hsl(var(--wine))]">{t.orders.paymentSettings}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t.orders.paymentSettingsSubtitle}</p>
      </header>
      {query.isLoading ? (
        <p className="mt-4 text-sm text-muted-foreground">{t.orders.loading}</p>
      ) : query.error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">{t.orders.loadError}</p>
      ) : (
        <>
          {METHODS.map((method) => (
            <form key={method} onSubmit={(event) => void saveMethod(event, method)}
              className="mt-5 rounded-2xl border border-border bg-background/60 p-4" data-testid={`form-payment-settings-${method}`}>
              <h3 className="font-bold text-[hsl(var(--wine))]">{t.checkout.paymentOptions[method]}</h3>
              <label className="mt-3 block text-xs font-bold">
                <span>{t.orders.paymentAccountDetails}</span>
                <input value={form[method].accountDetails} maxLength={500} autoComplete="off"
                  onChange={(event) => updateField(method, "accountDetails", event.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm font-normal"
                  data-testid={`input-payment-details-${method}`} />
              </label>
              <label className="mt-3 block text-xs font-bold">
                <span>{t.orders.paymentInstructions}</span>
                <textarea value={form[method].instructions} maxLength={1000} rows={3}
                  onChange={(event) => updateField(method, "instructions", event.target.value)}
                  className="mt-1.5 w-full resize-y rounded-xl border border-input bg-card p-3 text-sm font-normal"
                  data-testid={`input-payment-instructions-${method}`} />
              </label>
              <button type="submit" disabled={Boolean(saving)}
                className="btn-rose mt-3 min-h-10 rounded-full px-5 text-sm font-bold disabled:opacity-60"
                data-testid={`button-save-payment-settings-${method}`}>
                {saving === method ? t.orders.updating : t.orders.savePaymentSettings}
              </button>
              {saved === method && <p role="status" className="mt-2 text-xs text-emerald-700">{t.orders.paymentSettingsSaved}</p>}
            </form>
          ))}
          <div className="mt-5 rounded-2xl border border-border bg-background/60 p-4">
            <h3 className="font-bold text-[hsl(var(--wine))]">{t.checkout.paymentOptions.binance}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{t.orders.paymentMethodReadOnly}</p>
            {binance?.accountDetails && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <code className="rounded-xl bg-card px-3 py-2 text-sm" dir="ltr"><bdi>{binance.accountDetails}</bdi></code>
                <button type="button" onClick={() => void copyBinanceId()}
                  className="btn-outline inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold">
                  <Copy className="h-4 w-4" />{binanceCopied ? t.checkout.copied : t.checkout.copyPaymentDetails}
                </button>
              </div>
            )}
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        </>
      )}
    </section>
  );
}
