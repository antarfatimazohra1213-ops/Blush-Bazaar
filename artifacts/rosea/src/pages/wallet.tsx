import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { useUser } from "@clerk/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import {
  createTopUp,
  getWallet,
  markWalletNotificationRead,
  requestWalletPayment,
  uploadTopUpProof,
  type WalletMethod,
  type WalletNotificationType,
} from "@/lib/wallet-api";

function formatDzd(value: string, lang: "en" | "ar") {
  const amount = Number(BigInt(value));
  return new Intl.NumberFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string, lang: "en" | "ar") {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function statusText(status: string, t: ReturnType<typeof useI18n>["t"]) {
  if (status === "awaiting_proof") return t.wallet.awaitingProof;
  if (status === "pending") return t.wallet.pending;
  if (status === "credited") return t.wallet.credited;
  if (status === "approved") return t.wallet.approved;
  return t.wallet.rejected;
}

function errorText(error: unknown, t: ReturnType<typeof useI18n>["t"]) {
  const code = error instanceof Error ? error.message : "";
  if (code === "insufficient_balance") return t.wallet.insufficientBalance;
  if (code === "payment_method_unavailable") return t.wallet.methodUnavailable;
  if (code === "duplicate_payment_reference" || code === "duplicate_proof") return t.wallet.duplicateReference;
  if (code === "order_payment_exists") return t.wallet.duplicateOrder;
  if (code === "too_many_top_up_requests" || code === "too_many_order_payment_requests") return t.wallet.tooManyRequests;
  if (code === "balance_limit") return t.wallet.balanceLimit;
  if (code === "invalid_top_up" || code === "invalid_order_payment") return t.wallet.invalidAmount;
  return t.wallet.requestError;
}

function notificationText(type: WalletNotificationType, t: ReturnType<typeof useI18n>["t"]) {
  if (type === "refund_credited") return t.wallet.noticeRefund;
  if (type === "top_up_approved") return t.wallet.noticeTopUp;
  if (type === "top_up_rejected") return t.wallet.noticeTopUpRejected;
  if (type === "order_payment_approved") return t.wallet.noticePayment;
  return t.wallet.noticePaymentRejected;
}

function statusBadge(status: string, t: ReturnType<typeof useI18n>["t"]) {
  const positive = status === "approved" || status === "credited";
  const negative = status === "rejected";
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${positive ? "bg-emerald-50 text-emerald-800" : negative ? "bg-rose-50 text-rose-800" : "bg-secondary text-[hsl(var(--wine))]"}`}>
      {statusText(status, t)}
    </span>
  );
}

export default function WalletPage() {
  const { t, lang } = useI18n();
  const { isLoaded, isSignedIn } = useUser();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<WalletMethod | "">("");
  const [paymentReference, setPaymentReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [orderAmount, setOrderAmount] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [retryFiles, setRetryFiles] = useState<Record<string, File>>({});
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  usePageMeta(t.meta.walletTitle, t.meta.walletDesc, t.meta.suffix);

  const walletQuery = useQuery({
    queryKey: ["wallet"],
    queryFn: getWallet,
    enabled: isLoaded && Boolean(isSignedIn),
    retry: 1,
  });
  const snapshot = walletQuery.data;
  const methods = snapshot?.paymentMethods ?? [];
  const activeMethod = useMemo(() => methods.find((item) => item.method === method), [methods, method]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["wallet"] });
  const onTopUpSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!method) {
      setError(t.wallet.requestError);
      return;
    }
    setBusy("top-up");
    try {
      const request = await createTopUp({
        amountDzd: amount,
        method,
        paymentReference: paymentReference.trim() || undefined,
      });
      let proofUploadFailed = false;
      if (proof) {
        try {
          await uploadTopUpProof(request.id, proof);
        } catch {
          proofUploadFailed = true;
        }
      }
      setAmount("");
      setPaymentReference("");
      setProof(null);
      const fileInput = document.querySelector<HTMLInputElement>("#wallet-proof");
      if (fileInput) fileInput.value = "";
      if (proofUploadFailed) {
        setError(t.wallet.proofUploadError.replace("{reference}", request.requestReference));
      } else {
        setMessage(t.wallet.topUpSubmittedWithRef.replace("{reference}", request.requestReference));
      }
      await refresh();
    } catch (cause) {
      setError(errorText(cause, t));
      await refresh();
    } finally {
      setBusy("");
    }
  };

  const retryProof = async (id: string, requestReference: string) => {
    const file = retryFiles[id];
    if (!file) return;
    setBusy(id);
    setError("");
    setMessage("");
    try {
      await uploadTopUpProof(id, file);
      setRetryFiles((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      setMessage(t.wallet.topUpSubmittedWithRef.replace("{reference}", requestReference));
      await refresh();
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy("");
    }
  };

  const onWalletPaymentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy("order-payment");
    try {
      await requestWalletPayment({ amountDzd: orderAmount, orderReference });
      setOrderAmount("");
      setOrderReference("");
      setMessage(t.wallet.orderPaymentSubmitted);
      await refresh();
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy("");
    }
  };

  const markRead = async (id: string) => {
    try {
      await markWalletNotificationRead(id);
      await refresh();
    } catch {
      setError(t.wallet.actionError);
    }
  };

  if (!isLoaded) {
    return <div className="mx-auto max-w-5xl px-5 py-16 text-center text-sm text-muted-foreground" role="status">{t.auth.accountSubtitle}</div>;
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 sm:py-16">
        <section className="soft-card rounded-[2rem] p-7 text-center sm:p-10">
          <p className="eyebrow">{t.wallet.nav}</p>
          <h1 className="mt-2 text-3xl text-[hsl(var(--wine))] sm:text-4xl">{t.wallet.signInRequired}</h1>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/sign-in" className="btn-outline rounded-full px-6 py-3 text-sm font-bold">{t.wallet.login}</Link>
            <Link href="/sign-up" className="btn-rose rounded-full px-6 py-3 text-sm font-bold">{t.wallet.register}</Link>
          </div>
        </section>
      </div>
    );
  }

  if (walletQuery.isLoading) {
    return <div className="mx-auto max-w-5xl px-5 py-16 text-center text-sm text-muted-foreground" role="status">{t.reviews.loading}</div>;
  }
  if (walletQuery.isError || !snapshot) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 text-center">
        <div className="soft-card rounded-3xl p-7 text-sm text-[hsl(var(--wine))]" role="alert">
          {t.wallet.walletUnavailable}
          <button onClick={() => void walletQuery.refetch()} type="button" className="btn-outline mt-4 rounded-full px-5 py-2 font-bold">{t.error.retry}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-5 sm:py-12" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="mb-7 text-center sm:mb-9">
        <p className="eyebrow">{t.wallet.nav}</p>
        <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.wallet.title}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{t.wallet.subtitle}</p>
      </header>

      <section className="wallet-balance-card rounded-[1.8rem] p-6 text-center shadow-sm sm:p-8" aria-label={t.wallet.balance}>
        <p className="text-sm font-semibold text-white/80">{t.wallet.balance}</p>
        <p className="mt-2 text-4xl font-bold tracking-tight text-white sm:text-5xl" dir="ltr">{formatDzd(snapshot.balanceDzd, lang)}</p>
      </section>

      {snapshot.notifications.some((item) => !item.readAt) && (
        <section className="mt-5 grid gap-2" aria-label={t.wallet.notifications}>
          {snapshot.notifications.filter((item) => !item.readAt).map((item) => (
            <article key={item.id} className="soft-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[hsl(var(--wine))]">{notificationText(item.type, t)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.amountDzd ? `${formatDzd(item.amountDzd, lang)} · ` : ""}{item.referenceLabel || formatDate(item.createdAt, lang)}
                </p>
              </div>
              <button type="button" onClick={() => void markRead(item.id)} className="btn-outline rounded-full px-4 py-2 text-xs font-bold">{t.wallet.dismiss}</button>
            </article>
          ))}
        </section>
      )}

      {message && <p role="status" className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{message}</p>}
      {error && <p role="alert" className="mt-5 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-2xl text-[hsl(var(--wine))]">{t.wallet.topUpTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.wallet.topUpHelp}</p>
          {methods.length === 0 ? (
            <p className="mt-5 rounded-2xl bg-secondary/70 p-4 text-sm leading-relaxed text-[hsl(var(--wine))]">{t.wallet.noMethods}</p>
          ) : (
            <form onSubmit={(event) => void onTopUpSubmit(event)} className="mt-5 grid gap-4">
              <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
                {t.wallet.amount}
                <input required inputMode="numeric" pattern="[0-9]*" maxLength={14} value={amount} onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))}
                  className="form-input" autoComplete="off" />
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
                {t.wallet.method}
                <select required value={method} onChange={(event) => setMethod(event.target.value as WalletMethod | "")} className="form-input">
                  <option value="">{t.wallet.method}</option>
                  {methods.map((item) => <option key={item.method} value={item.method}>
                    {item.method === "baridimob" ? t.wallet.methodBaridimob : item.method === "ccp" ? t.wallet.methodCcp : t.wallet.methodBinance}
                  </option>)}
                </select>
              </label>
              {activeMethod && <div className="rounded-2xl border border-border bg-background/80 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[hsl(var(--wine))]">{t.wallet.instructions}</p>
                <p dir="auto" className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/85">{activeMethod.instructions}</p>
              </div>}
              <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
                {t.wallet.paymentReference}
                <input minLength={2} maxLength={120} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)}
                  className="form-input" autoComplete="off" />
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
                {t.wallet.proof}
                <input id="wallet-proof" type="file" accept="image/jpeg,image/png" onChange={(event) => setProof(event.target.files?.[0] ?? null)}
                  className="form-input file:me-3 file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-bold" />
                <span className="text-xs font-normal text-muted-foreground">{t.wallet.proofHelp}</span>
              </label>
              <button disabled={busy === "top-up"} type="submit" className="btn-rose w-full rounded-full px-5 py-3 text-sm font-bold disabled:opacity-60">
                {busy === "top-up" ? t.wallet.uploading : t.wallet.submitTopUp}
              </button>
            </form>
          )}
        </section>

        <section className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-2xl text-[hsl(var(--wine))]">{t.wallet.orderPaymentTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.wallet.orderPaymentHelp}</p>
          <form onSubmit={(event) => void onWalletPaymentSubmit(event)} className="mt-5 grid gap-4">
            <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
              {t.wallet.orderReference}
              <input required minLength={2} maxLength={120} value={orderReference} onChange={(event) => setOrderReference(event.target.value)}
                className="form-input" autoComplete="off" />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
              {t.wallet.amount}
              <input required inputMode="numeric" pattern="[0-9]*" maxLength={14} value={orderAmount} onChange={(event) => setOrderAmount(event.target.value.replace(/\D/g, ""))}
                className="form-input" autoComplete="off" />
            </label>
            <button disabled={busy === "order-payment"} type="submit" className="btn-outline w-full rounded-full px-5 py-3 text-sm font-bold disabled:opacity-60">
              {busy === "order-payment" ? t.wallet.uploading : t.wallet.requestPayment}
            </button>
          </form>
        </section>
      </div>

      <section className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-xl text-[hsl(var(--wine))]">{t.wallet.topUpRequests}</h2>
          {snapshot.topUps.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t.wallet.noTopUps}</p> : (
            <div className="mt-4 grid gap-3">
              {snapshot.topUps.map((item) => (
                <article key={item.id} className="rounded-2xl border border-border bg-background/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[hsl(var(--wine))]">{t.wallet.requestedAmount}: <bdi dir="ltr">{formatDzd(item.amountDzd, lang)}</bdi></span>
                    {statusBadge(item.status, t)}
                  </div>
                  <p className="mt-2 break-words text-xs text-muted-foreground">
                    {t.wallet.requestReference}: <bdi dir="ltr">{item.requestReference}</bdi>
                  </p>
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    {item.method === "baridimob" ? t.wallet.methodBaridimob : item.method === "ccp" ? t.wallet.methodCcp : t.wallet.methodBinance}
                    {item.paymentReference ? <>{" · "}{t.wallet.paymentReference}: <bdi dir="ltr">{item.paymentReference}</bdi></> : ""}
                  </p>
                  {(item.creditedAmountDzd ?? (item.status === "approved" ? item.amountDzd : null)) && (
                    <p className="mt-1 text-xs font-semibold text-emerald-800">
                      {t.wallet.creditedAmount}: <bdi dir="ltr">{formatDzd(item.creditedAmountDzd ?? item.amountDzd, lang)}</bdi>
                    </p>
                  )}
                  <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
                  {(item.status === "awaiting_proof" || (item.status === "pending" && !item.hasProof)) && (
                    <div className="mt-3 grid gap-2">
                      <p className="text-xs text-muted-foreground">{t.wallet.awaitingUploadHelp}</p>
                      <input type="file" accept="image/jpeg,image/png" onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) setRetryFiles((current) => ({ ...current, [item.id]: file }));
                      }} className="form-input text-xs file:me-3 file:rounded-full file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-bold" />
                      <button type="button" disabled={!retryFiles[item.id] || busy === item.id} onClick={() => void retryProof(item.id, item.requestReference)}
                        className="btn-outline rounded-full px-4 py-2 text-xs font-bold disabled:opacity-50">
                        {busy === item.id ? t.wallet.uploading : t.wallet.retryUpload}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-xl text-[hsl(var(--wine))]">{t.wallet.paymentRequests}</h2>
          {snapshot.orderPayments.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t.wallet.noPaymentRequests}</p> : (
            <div className="mt-4 grid gap-3">
              {snapshot.orderPayments.map((item) => (
                <article key={item.id} className="rounded-2xl border border-border bg-background/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <bdi dir="ltr" className="font-bold text-[hsl(var(--wine))]">{formatDzd(item.amountDzd, lang)}</bdi>
                    {statusBadge(item.status, t)}
                  </div>
                  <p className="mt-2 break-words text-xs text-muted-foreground">{t.wallet.orderRef}: <bdi dir="ltr">{item.orderReference}</bdi></p>
                  <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-xl text-[hsl(var(--wine))]">{t.wallet.refunds}</h2>
          {snapshot.refunds.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t.wallet.noRefunds}</p> : (
            <div className="mt-4 grid gap-3">
              {snapshot.refunds.map((item) => (
                <article key={item.id} className="rounded-2xl border border-border bg-background/80 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <bdi dir="ltr" className="font-bold text-[hsl(var(--wine))]">{formatDzd(item.amountDzd, lang)}</bdi>
                    {statusBadge(item.status, t)}
                  </div>
                  <p className="mt-2 break-words text-xs text-muted-foreground">{t.wallet.orderRef}: <bdi dir="ltr">{item.orderReference}</bdi></p>
                  {item.reason && <p className="mt-1 break-words text-sm text-foreground/80">{item.reason}</p>}
                  <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-xl text-[hsl(var(--wine))]">{t.wallet.transactions}</h2>
          {snapshot.transactions.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t.wallet.noTransactions}</p> : (
            <div className="mt-4 grid gap-3">
              {snapshot.transactions.map((item) => (
                <article key={item.id} className="rounded-2xl border border-border bg-background/80 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[hsl(var(--wine))]">{t.wallet.kind[item.kind]}</p>
                      <p className="mt-1 break-words text-xs text-muted-foreground">
                        {t.wallet.transactionReference}: <bdi dir="ltr">{item.referenceLabel || item.referenceId}</bdi>
                        {item.paymentMethod ? ` · ${item.paymentMethod === "baridimob" ? t.wallet.methodBaridimob : item.paymentMethod === "ccp" ? t.wallet.methodCcp : t.wallet.methodBinance}` : ""}
                      </p>
                      <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
                    </div>
                    <div className="text-end">
                      <bdi dir="ltr" className={`font-bold ${item.direction === "credit" ? "text-emerald-800" : "text-[hsl(var(--wine))]"}`}>
                        {item.direction === "credit" ? "+" : "−"}{formatDzd(item.amountDzd, lang)}
                      </bdi>
                      <span className="mt-1 block text-xs font-semibold text-emerald-800">{t.wallet.completed}</span>
                    </div>
                  </div>
                  {item.memo && <p className="mt-2 break-words text-xs text-muted-foreground">{item.memo}</p>}
                  <p className="mt-2 text-xs text-muted-foreground">{t.wallet.balanceAfter}: <bdi dir="ltr">{formatDzd(item.balanceAfterDzd, lang)}</bdi></p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
      <div className="mt-6 text-center">
        <Link href="/" className="btn-outline inline-flex rounded-full px-6 py-3 text-sm font-bold">{t.auth.backToStore}</Link>
      </div>
    </div>
  );
}
