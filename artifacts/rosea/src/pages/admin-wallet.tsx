import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { usePageMeta } from "@/lib/format";
import {
  createAdminRefund,
  getAdminWalletOverview,
  moderateWalletRecord,
  searchWalletAccounts,
  setWalletMethod,
  type AdminWalletOverview,
  type WalletMethod,
} from "@/lib/wallet-api";

const METHODS: WalletMethod[] = ["baridimob", "ccp", "binance"];

function formatDzd(value: string, lang: "en" | "ar") {
  return new Intl.NumberFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(Number(BigInt(value)));
}

function formatDate(value: string, lang: "en" | "ar") {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "en-DZ", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function methodLabel(method: WalletMethod, t: ReturnType<typeof useI18n>["t"]) {
  if (method === "baridimob") return t.wallet.methodBaridimob;
  if (method === "ccp") return t.wallet.methodCcp;
  return t.wallet.methodBinance;
}

function adminError(error: unknown, t: ReturnType<typeof useI18n>["t"]) {
  const code = error instanceof Error ? error.message : "";
  if (code === "forbidden" || code === "admin_not_configured") return t.wallet.adminUnauthorized;
  if (code === "insufficient_balance") return t.wallet.insufficientBalance;
  if (code === "refund_already_exists_for_order") return t.wallet.duplicateRefund;
  if (code === "payment_setup_incomplete") return t.wallet.methodSetupRequired;
  if (code === "sensitive_payment_data") return t.wallet.sensitivePaymentData;
  if (code === "invalid_credit_amount") return t.wallet.invalidAmount;
  return t.wallet.actionError;
}

export default function AdminWalletPage() {
  const { t, lang } = useI18n();
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const [methodForms, setMethodForms] = useState<Record<WalletMethod, { enabled: boolean; instructions: string }>>({
    baridimob: { enabled: false, instructions: "" },
    ccp: { enabled: false, instructions: "" },
    binance: { enabled: false, instructions: "" },
  });
  const [complianceChecked, setComplianceChecked] = useState<Record<WalletMethod, boolean>>({
    baridimob: false, ccp: false, binance: false,
  });
  const [customerEmail, setCustomerEmail] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [accountResults, setAccountResults] = useState<Awaited<ReturnType<typeof searchWalletAccounts>>["accounts"]>([]);
  const [accountSearchDone, setAccountSearchDone] = useState(false);
  const [busy, setBusy] = useState("");
  const [issue, setIssue] = useState("");
  const [message, setMessage] = useState("");
  usePageMeta(t.meta.adminWalletTitle, t.meta.adminWalletDesc, t.meta.suffix);

  const overview = useQuery({
    queryKey: ["admin-wallet"],
    queryFn: getAdminWalletOverview,
    enabled: isLoaded && Boolean(user),
    retry: false,
  });

  useEffect(() => {
    if (!overview.data) return;
    setMethodForms((current) => {
      const next = { ...current };
      for (const item of overview.data.paymentMethods) {
        next[item.method] = { enabled: item.enabled, instructions: item.instructions };
      }
      return next;
    });
  }, [overview.data]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-wallet"] });
  const saveMethod = async (method: WalletMethod) => {
    setBusy(`method:${method}`);
    setIssue("");
    setMessage("");
    const form = methodForms[method];
    try {
      await setWalletMethod(method, {
        ...form,
        complianceConfirmed: form.enabled && complianceChecked[method],
      });
      setComplianceChecked((current) => ({ ...current, [method]: false }));
      setMessage(t.wallet.methodSaved);
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
    } catch (error) {
      setIssue(adminError(error, t));
    } finally {
      setBusy("");
    }
  };

  const createRefund = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy("refund-create");
    setIssue("");
    setMessage("");
    try {
      await createAdminRefund({
        customerEmail,
        amountDzd: refundAmount,
        orderReference: refundReference,
        reason: refundReason,
      });
      setCustomerEmail("");
      setRefundAmount("");
      setRefundReference("");
      setRefundReason("");
      setMessage(t.wallet.refundCreated);
      await refresh();
    } catch (error) {
      setIssue(adminError(error, t));
    } finally {
      setBusy("");
    }
  };

  const act = async (
    type: "top-ups" | "refunds" | "order-payments",
    id: string,
    action: "approve" | "reject",
    options?: { adminNote?: string; creditedAmountDzd?: string },
  ) => {
    const creditedAmountDzd = options?.creditedAmountDzd;
    if (type === "top-ups" && action === "approve") {
      if (!creditedAmountDzd || !/^[1-9]\d{0,13}$/.test(creditedAmountDzd) || BigInt(creditedAmountDzd) > 100_000_000n) {
        setIssue(t.wallet.invalidAmount);
        return;
      }
    }
    const confirmText = action !== "approve" ? "" : type === "top-ups"
      ? t.wallet.approveTopUpConfirm.replace("{amount}", formatDzd(creditedAmountDzd!, lang))
      : type === "refunds" ? t.wallet.approveRefundConfirm : t.wallet.approvePaymentConfirm;
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(`${type}:${id}`);
    setIssue("");
    setMessage("");
    try {
      await moderateWalletRecord(type, id, action, options?.adminNote ?? adminNote, creditedAmountDzd);
      setAdminNote("");
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["wallet"] });
    } catch (error) {
      setIssue(adminError(error, t));
    } finally {
      setBusy("");
    }
  };

  const searchAccounts = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (accountSearch.trim().length < 3) return;
    setBusy("account-search");
    setIssue("");
    try {
      const response = await searchWalletAccounts(accountSearch.trim());
      setAccountResults(response.accounts);
      setAccountSearchDone(true);
    } catch (error) {
      setIssue(adminError(error, t));
    } finally {
      setBusy("");
    }
  };

  if (!isLoaded) {
    return <div className="mx-auto max-w-5xl px-5 py-16 text-center text-sm text-muted-foreground" role="status">{t.reviews.adminLoading}</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12">
        <section className="soft-card rounded-3xl p-7 text-center">
          <h1 className="text-3xl text-[hsl(var(--wine))]">{t.wallet.adminTitle}</h1>
          <p className="mt-3 text-sm text-muted-foreground">{t.wallet.signInRequired}</p>
          <Link href="/sign-in?next=%2Fadmin%2Fwallet" className="btn-rose mt-5 inline-flex rounded-full px-6 py-3 text-sm font-bold">{t.wallet.login}</Link>
        </section>
      </div>
    );
  }

  if (overview.isError) {
    const code = overview.error instanceof Error ? overview.error.message : "";
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 text-center">
        <section className="soft-card rounded-3xl p-7" role="alert">
          <h1 className="text-3xl text-[hsl(var(--wine))]">{t.wallet.adminTitle}</h1>
          <p className="mt-3 text-sm text-[hsl(var(--wine))]">
            {code === "forbidden" || code === "admin_not_configured" ? t.wallet.adminUnauthorized : t.wallet.adminLoadError}
          </p>
          <button type="button" onClick={() => void overview.refetch()} className="btn-outline mt-5 rounded-full px-5 py-2.5 text-sm font-bold">{t.error.retry}</button>
        </section>
      </div>
    );
  }
  if (overview.isLoading || !overview.data) {
    return <div className="mx-auto max-w-5xl px-5 py-16 text-center text-sm text-muted-foreground" role="status">{t.reviews.adminLoading}</div>;
  }

  const data: AdminWalletOverview = overview.data;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-12" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{t.wallet.adminTitle}</p>
          <h1 className="mt-2 text-4xl text-[hsl(var(--wine))] sm:text-5xl">{t.wallet.adminTitle}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{t.wallet.adminSubtitle}</p>
        </div>
        <button type="button" onClick={() => void signOut({ redirectUrl: "/" })} className="btn-outline self-start rounded-full px-5 py-2.5 text-sm font-bold sm:self-auto">{t.auth.logout}</button>
      </header>
      {issue && <p role="alert" className="mt-5 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{issue}</p>}
      {message && <p role="status" className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{message}</p>}

      <section className="soft-card mt-7 rounded-[1.8rem] p-5 sm:p-7">
        <h2 className="text-2xl text-[hsl(var(--wine))]">{t.wallet.methodsTitle}</h2>
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950">{t.wallet.methodSafety}</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {METHODS.map((method) => (
            <div key={method} className="rounded-2xl border border-border bg-background/70 p-4">
              <h3 className="text-lg font-bold text-[hsl(var(--wine))]">{methodLabel(method, t)}</h3>
              <label className="mt-3 flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={methodForms[method].enabled}
                  onChange={(event) => setMethodForms((current) => ({ ...current, [method]: { ...current[method], enabled: event.target.checked } }))} />
                {t.wallet.methodEnabled}
              </label>
              <label className="mt-3 grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
                {t.wallet.instructions}
                <textarea rows={4} maxLength={2000} value={methodForms[method].instructions}
                  onChange={(event) => setMethodForms((current) => ({ ...current, [method]: { ...current[method], instructions: event.target.value } }))}
                  placeholder={t.wallet.methodInstructionsPlaceholder} className="form-input resize-y" />
              </label>
              {methodForms[method].enabled && (
                <label className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <input type="checkbox" checked={complianceChecked[method]}
                    onChange={(event) => setComplianceChecked((current) => ({ ...current, [method]: event.target.checked }))} className="mt-0.5" />
                  {t.wallet.legalConfirm}
                </label>
              )}
              <button type="button" disabled={busy === `method:${method}`}
                onClick={() => void saveMethod(method)}
                className="btn-outline mt-4 w-full rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-60">
                {t.wallet.saveMethod}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="soft-card mt-6 rounded-[1.8rem] p-5 sm:p-7">
        <h2 className="text-2xl text-[hsl(var(--wine))]">{t.wallet.createRefund}</h2>
        <form onSubmit={(event) => void createRefund(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
            {t.wallet.customerEmail}
            <input required type="email" maxLength={320} value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} className="form-input" />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
            {t.wallet.refundAmount}
            <input required inputMode="numeric" pattern="[0-9]*" maxLength={14} value={refundAmount} onChange={(event) => setRefundAmount(event.target.value.replace(/\D/g, ""))} className="form-input" />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
            {t.wallet.orderRef}
            <input required minLength={2} maxLength={120} value={refundReference} onChange={(event) => setRefundReference(event.target.value)} className="form-input" />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
            {t.wallet.reason}
            <input maxLength={500} value={refundReason} onChange={(event) => setRefundReason(event.target.value)} className="form-input" />
          </label>
          <button disabled={busy === "refund-create"} type="submit" className="btn-rose rounded-full px-5 py-3 text-sm font-bold disabled:opacity-60 sm:col-span-2">
            {busy === "refund-create" ? t.wallet.uploading : t.wallet.createRefund}
          </button>
        </form>
      </section>

      <label className="mt-6 grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
        {t.wallet.adminNote}
        <input maxLength={500} value={adminNote} onChange={(event) => setAdminNote(event.target.value)} placeholder={t.wallet.adminNotePlaceholder} className="form-input" />
      </label>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <QueueSection title={t.wallet.pendingTopUps} empty={t.wallet.adminNoItems} count={data.topUps.length}>
          {data.topUps.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-background/75 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-[hsl(var(--wine))]">{t.wallet.requestedAmount}: <bdi dir="ltr">{formatDzd(item.amountDzd, lang)}</bdi> · {methodLabel(item.method, t)}</p>
                  <p className="mt-1 break-all text-xs text-muted-foreground"><bdi dir="ltr">{item.customerEmail || item.clerkUserId}</bdi></p>
                  <p className="mt-1 break-words text-xs text-muted-foreground">{t.wallet.requestReference}: <bdi dir="ltr">{item.requestReference}</bdi></p>
                  {item.paymentReference && <p className="mt-1 break-words text-xs text-muted-foreground">{t.wallet.paymentReference}: <bdi dir="ltr">{item.paymentReference}</bdi></p>}
                  {(item.creditedAmountDzd ?? (item.status === "approved" ? item.amountDzd : null)) && (
                    <p className="mt-1 text-xs font-semibold text-emerald-800">
                      {t.wallet.creditedAmount}: <bdi dir="ltr">{formatDzd(item.creditedAmountDzd ?? item.amountDzd, lang)}</bdi>
                    </p>
                  )}
                  {item.adminNote && <p className="mt-1 break-words text-xs text-muted-foreground">{t.wallet.adminNote}: {item.adminNote}</p>}
                  <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
                  {item.reviewedAt && <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.reviewedAt}>{formatDate(item.reviewedAt, lang)}</time>}
                </div>
                <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${item.status === "approved" ? "bg-emerald-50 text-emerald-800" : item.status === "rejected" ? "bg-rose-50 text-rose-800" : "bg-secondary text-[hsl(var(--wine))]"}`}>
                  {item.status === "awaiting_proof" ? t.wallet.awaitingProof : item.status === "pending" ? t.wallet.pending : item.status === "approved" ? t.wallet.approved : t.wallet.rejected}
                </span>
              </div>
              {item.hasProof ? (
                <a href={`/api/admin/wallet/top-ups/${encodeURIComponent(item.id)}/proof`} target="_blank" rel="noreferrer"
                  className="btn-outline mt-3 inline-flex rounded-full px-3 py-2 text-xs font-bold">{t.wallet.viewProof}</a>
              ) : <p className="mt-3 text-xs text-muted-foreground">{t.wallet.noProof}</p>}
              {(item.status === "pending" || item.status === "awaiting_proof") && (
                <TopUpModerationControls id={item.id} busy={busy} t={t}
                  act={(id, action, creditedAmount, note) => act("top-ups", id, action, { creditedAmountDzd: creditedAmount, adminNote: note })} />
              )}
            </article>
          ))}
        </QueueSection>
        <QueueSection title={t.wallet.pendingRefunds} empty={t.wallet.adminNoItems} count={data.refunds.length}>
          {data.refunds.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-background/75 p-4">
              <p className="font-bold text-[hsl(var(--wine))]"><bdi dir="ltr">{formatDzd(item.amountDzd, lang)}</bdi> · <bdi dir="ltr">{item.customerEmail || item.clerkUserId}</bdi></p>
              <p className="mt-1 break-words text-xs text-muted-foreground">{t.wallet.orderRef}: <bdi dir="ltr">{item.orderReference}</bdi></p>
              {item.reason && <p className="mt-2 break-words text-sm text-foreground/80">{item.reason}</p>}
              <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
              <ModerationButtons id={item.id} type="refunds" busy={busy} t={t} act={act} />
            </article>
          ))}
        </QueueSection>
        <QueueSection title={t.wallet.pendingPayments} empty={t.wallet.adminNoItems} count={data.orderPayments.length}>
          {data.orderPayments.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-background/75 p-4">
              <p className="font-bold text-[hsl(var(--wine))]"><bdi dir="ltr">{formatDzd(item.amountDzd, lang)}</bdi> · <bdi dir="ltr">{item.customerEmail || item.clerkUserId}</bdi></p>
              <p className="mt-1 break-words text-xs text-muted-foreground">{t.wallet.orderRef}: <bdi dir="ltr">{item.orderReference}</bdi></p>
              <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
              <ModerationButtons id={item.id} type="order-payments" busy={busy} t={t} act={act} />
            </article>
          ))}
        </QueueSection>

        <section className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
          <h2 className="text-xl text-[hsl(var(--wine))]">{t.wallet.accounts}</h2>
          <form onSubmit={(event) => void searchAccounts(event)} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input type="search" minLength={3} maxLength={320} value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)}
              placeholder={t.wallet.searchCustomer} className="form-input min-w-0 flex-1" />
            <button disabled={busy === "account-search"} type="submit" className="btn-outline rounded-full px-5 py-3 text-sm font-bold">{t.wallet.search}</button>
          </form>
          {!accountSearchDone ? null : accountResults.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">{t.wallet.noAccounts}</p>
          ) : (
            <div className="mt-4 grid gap-2">
              {accountResults.map((account) => (
                <article key={account.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
                  <bdi dir="ltr" className="break-all text-muted-foreground">{account.customerEmail || account.clerkUserId}</bdi>
                  <bdi dir="ltr" className="font-bold text-[hsl(var(--wine))]">{formatDzd(account.balanceDzd, lang)}</bdi>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="soft-card mt-6 rounded-[1.8rem] p-5 sm:p-7">
        <h2 className="text-2xl text-[hsl(var(--wine))]">{t.wallet.ledger}</h2>
        {data.transactions.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t.wallet.noTransactions}</p> : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {data.transactions.map((item) => (
              <article key={item.id} className="rounded-2xl border border-border bg-background/75 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[hsl(var(--wine))]">{t.wallet.kind[item.kind]}</p>
                    <p className="mt-1 break-all text-xs text-muted-foreground"><bdi dir="ltr">{item.customerEmail || item.clerkUserId}</bdi></p>
                  </div>
                  <bdi dir="ltr" className="font-bold">{item.direction === "credit" ? "+" : "−"}{formatDzd(item.amountDzd, lang)}</bdi>
                </div>
                <p className="mt-2 break-words text-xs text-muted-foreground">
                  {t.wallet.transactionReference}: <bdi dir="ltr">{item.referenceLabel || item.referenceId}</bdi>
                  {item.paymentMethod ? ` · ${methodLabel(item.paymentMethod, t)}` : ""}
                </p>
                <p className="mt-1 text-xs font-semibold text-emerald-800">{t.wallet.completed}</p>
                <p className="mt-1 break-words text-xs text-muted-foreground">{item.memo}</p>
                <time className="mt-1 block text-xs text-muted-foreground" dateTime={item.createdAt}>{formatDate(item.createdAt, lang)}</time>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function QueueSection({ title, empty, count, children }: { title: string; empty: string; count: number; children: ReactNode }) {
  return (
    <section className="soft-card min-w-0 rounded-[1.7rem] p-5 sm:p-6">
      <h2 className="text-xl text-[hsl(var(--wine))]">{title} <span className="text-sm text-muted-foreground">({count})</span></h2>
      {count === 0 ? <p className="mt-4 text-sm text-muted-foreground">{empty}</p> : <div className="mt-4 grid gap-3">{children}</div>}
    </section>
  );
}

function TopUpModerationControls({
  id,
  busy,
  t,
  act,
}: {
  id: string;
  busy: string;
  t: ReturnType<typeof useI18n>["t"];
  act: (id: string, action: "approve" | "reject", creditedAmountDzd?: string, adminNote?: string) => Promise<void>;
}) {
  const [creditedAmountDzd, setCreditedAmountDzd] = useState("");
  const [adminNote, setAdminNote] = useState("");

  return (
    <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
        {t.wallet.depositCreditAmount}
        <input required inputMode="numeric" pattern="[0-9]*" maxLength={14} value={creditedAmountDzd}
          onChange={(event) => setCreditedAmountDzd(event.target.value.replace(/\D/g, ""))}
          className="form-input" autoComplete="off" />
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
        {t.wallet.adminNote}
        <textarea rows={2} maxLength={500} value={adminNote} onChange={(event) => setAdminNote(event.target.value)}
          placeholder={t.wallet.adminNotePlaceholder} className="form-input resize-y" />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="button" disabled={Boolean(busy)} onClick={() => void act(id, "approve", creditedAmountDzd, adminNote)}
          className="btn-rose rounded-full px-4 py-2 text-xs font-bold disabled:opacity-60">{t.wallet.approve}</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => void act(id, "reject", undefined, adminNote)}
          className="btn-outline rounded-full px-4 py-2 text-xs font-bold disabled:opacity-60">{t.wallet.reject}</button>
      </div>
    </div>
  );
}

function ModerationButtons({
  id, type, busy, t, act,
}: {
  id: string;
  type: "top-ups" | "refunds" | "order-payments";
  busy: string;
  t: ReturnType<typeof useI18n>["t"];
  act: (type: "top-ups" | "refunds" | "order-payments", id: string, action: "approve" | "reject") => Promise<void>;
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" disabled={Boolean(busy)} onClick={() => void act(type, id, "approve")}
        className="btn-rose rounded-full px-4 py-2 text-xs font-bold disabled:opacity-60">{t.wallet.approve}</button>
      <button type="button" disabled={Boolean(busy)} onClick={() => void act(type, id, "reject")}
        className="btn-outline rounded-full px-4 py-2 text-xs font-bold disabled:opacity-60">{t.wallet.reject}</button>
    </div>
  );
}
