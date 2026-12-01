import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Copy, FileText, ShieldCheck, Upload, X } from "lucide-react";
import {
  completeCustomerOrderProofUpload,
  createCustomerOrder,
  requestCustomerOrderProofUpload,
  useGetOrderPaymentMethods,
} from "@workspace/api-client-react";
import { useCart, type ResolvedLine } from "@/lib/cart";
import { useI18n, type Lang } from "@/lib/i18n";
import type { Dict } from "@/lib/dict";
import { amountLabel, formatDZD, normalizeDzPhone, priceLabel, usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { TotalsList } from "@/components/shop/totals";
import { EmptyState } from "./cart";
import { img } from "@/config";
import {
  buildCustomerOrderInput,
  buildOrderTrackingPath,
  ORDER_PAYMENT_METHODS,
  type OrderPaymentMethod,
} from "@/lib/order-request";
import { saveOrderTrackingLink } from "@/lib/order-tracking";
import {
  getPlayerIdRule,
  getTextServerRule,
  isPlayerIdValid,
  isServerValueValid,
  normalizePlayerId,
  normalizeServerValue,
} from "@/lib/player-id-validation";

type Fields = { name: string; phone: string; email: string; note: string; paymentTime: string };
type Acct = { id: string; server: string; platform: string };
type Errors = Record<string, string | undefined>;
type CreatedRequest = { reference: string; trackingPath: string; trackingToken: string; proofUploaded: boolean };

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
const BARIDIMOB_RECEIPT_EMAIL = "celestia.crystals00@gmail.com";
const RECEIPT_MIME_EXTENSIONS: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"],
};

export function validateReceiptFile(file: Pick<File, "name" | "size" | "type">): "unsupported" | "too_large" | null {
  const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? "";
  if (!RECEIPT_MIME_EXTENSIONS[file.type]?.includes(extension)) return "unsupported";
  if (file.size <= 0 || file.size > MAX_RECEIPT_BYTES) return "too_large";
  return null;
}

export function createTemporaryOrderReference(random = Math.random): string {
  return `DRAFT-${Math.floor(random() * 0xffffffff).toString(16).padStart(8, "0").toUpperCase()}`;
}

export function createCheckoutEditHandler<T>(
  update: (value: T) => void,
  invalidate: () => void,
): (value: T) => void {
  return (value) => {
    update(value);
    invalidate();
  };
}

export function checkoutCartSignature(lines: ResolvedLine[], lang: Lang): string {
  return JSON.stringify([
    lang,
    lines.map((line) => [line.key, line.pkg.id, line.qty, line.unit, line.lineTotal]),
  ]);
}

export function invalidateCheckoutForCartChange(
  previousSignature: string,
  nextSignature: string,
  invalidate: () => void,
): boolean {
  if (previousSignature === nextSignature) return false;
  invalidate();
  return true;
}

const inputCls = "mt-1.5 h-12 w-full rounded-2xl border bg-card px-4 text-base outline-none transition focus:border-[hsl(var(--rose))] md:text-sm";
const SECRET = /password|passcode|mot de passe|otp|token|كلمة (?:ال)?(?:مرور|سر)|رمز التحقق/i;

function validate(
  f: Fields,
  lines: ResolvedLine[],
  acct: Record<string, Acct>,
  t: Dict,
  lang: Lang,
  paymentMethod: OrderPaymentMethod | "",
): Errors {
  const e: Errors = {};
  const customerName = f.name.trim();
  if (SECRET.test(customerName)) e.name = t.checkout.errNameSecret;
  else if (customerName.length < 2 || customerName.length > 80) e.name = t.checkout.errName;
  const customerEmail = (f.email ?? "").trim();
  if (customerEmail && (
    customerEmail.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
  )) e.email = t.checkout.errEmail;
  if (!paymentMethod) e.paymentMethod = t.checkout.errPaymentMethod;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(f.paymentTime)) e.paymentTime = t.checkout.errPaymentTime;
  if (f.phone.trim() && !normalizeDzPhone(f.phone)) e.phone = t.checkout.errPhone;
  lines.forEach((l, i) => {
    const a = acct[l.key] ?? { id: "", server: "", platform: "" };
    if (!a.id.trim()) e[`id-${i}`] = t.checkout.errId(l.game.accountLabel[lang]);
    else if (SECRET.test(a.id)) e[`id-${i}`] = t.checkout.errSecret;
    else if (!isPlayerIdValid(l.game.slug, a.id)) {
      const rule = getPlayerIdRule(l.game.slug);
      e[`id-${i}`] = t.checkout.errIdFormat(rule.format[lang]);
    }
    if (l.game.server && !a.server.trim()) e[`server-${i}`] = t.checkout.errServer(l.game.server.label[lang]);
    else if (l.game.server && !isServerValueValid(l.game.slug, l.game.server, a.server)) {
      e[`server-${i}`] = l.game.server.kind === "select"
        ? t.checkout.errServer(l.game.server.label[lang])
        : t.checkout.errServerFormat(getTextServerRule(l.game.slug).format[lang]);
    }
    if (l.game.platform && !isServerValueValid(l.game.slug, l.game.platform, a.platform)) {
      e[`platform-${i}`] = t.checkout.errServer(l.game.platform.label[lang]);
    }
  });
  if (SECRET.test(f.note)) e.note = t.checkout.errNote;
  return e;
}

function fieldDisplay(gameSlug: string, s: NonNullable<ResolvedLine["game"]["server"]>, value: string, lang: Lang) {
  if (s?.kind === "select") return s.options.find((o) => o.value === value)?.label[lang] ?? value;
  return normalizeServerValue(gameSlug, s, value);
}

export function buildMessage(
  lines: ResolvedLine[],
  f: Fields,
  acct: Record<string, Acct>,
  totals: { known: number; unpriced: number; total: number | null },
  t: Dict,
  lang: Lang,
  reference?: string,
  paymentMethod?: OrderPaymentMethod,
  receiptName?: string,
) {
  const m = t.checkout.msg;
  const out = [m.hello];
  if (reference) out.push("", `${m.orderId}: ${reference}${reference.startsWith("DRAFT-") ? ` ${t.checkout.temporaryReference}` : ""}`);
  out.push(`${m.channel}: ${m.websiteChannel}`);
  out.push("");
  lines.forEach((l, i) => {
    const a = acct[l.key] ?? { id: "", server: "", platform: "" };
    out.push(`${i + 1}. ${lang === "ar" ? l.game.nameAr ?? l.game.name : l.game.name} — ${amountLabel(l.game, l.pkg, lang)}`);
    out.push(`   ${m.qty}: ${l.qty} | ${m.unit}: ${priceLabel(l.unit, lang)} | ${m.line}: ${l.lineTotal === null ? t.price.onRequest : formatDZD(l.lineTotal, lang)}`);
    out.push(`   ${m.uid}: ${normalizePlayerId(l.game.slug, a.id)}`);
    if (l.game.server) out.push(`   ${l.game.server.label[lang]}: ${fieldDisplay(l.game.slug, l.game.server, a.server, lang)}`);
    if (l.game.platform) out.push(`   ${l.game.platform.label[lang]}: ${fieldDisplay(l.game.slug, l.game.platform, a.platform, lang)}`);
    out.push("");
  });
  if (paymentMethod) out.push(`${m.paymentMethod}: ${t.checkout.paymentOptions[paymentMethod]}`);
  out.push(`${m.paymentTime}: ${f.paymentTime}`);
  if (receiptName) out.push(`${m.paymentReceipt}: ${receiptName}`);
  out.push("");
  if (totals.unpriced > 0) {
    if (totals.known > 0) out.push(`${m.known}: ${formatDZD(totals.known, lang)}`);
    out.push(m.unpriced(totals.unpriced), `${m.total}: ${m.tbc}`);
  } else if (totals.total !== null) out.push(`${m.total}: ${formatDZD(totals.total, lang)}`);
  out.push(m.status, "", `${m.customerInfo}:`, `${m.name}: ${f.name.trim()}`);
  const phone = normalizeDzPhone(f.phone);
  if (phone) out.push(`${m.phone}: ${phone}`);
  const email = (f.email ?? "").trim();
  if (email) out.push(`${m.email}: ${email}`);
  if (f.note.trim()) out.push(`${m.notes}: ${f.note.trim()}`);
  out.push("", m.outro);
  return out.join("\n");
}

export function prepareCheckout(
  f: Fields,
  lines: ResolvedLine[],
  acct: Record<string, Acct>,
  totals: { known: number; unpriced: number; total: number | null },
  t: Dict,
  lang: Lang,
  paymentMethod: OrderPaymentMethod | "" = "",
  reference?: string,
  receiptName?: string,
): { errors: Errors; message?: string } {
  const errors = validate(f, lines, acct, t, lang, paymentMethod);
  if (Object.values(errors).some(Boolean)) return { errors };
  return { errors, message: buildMessage(lines, f, acct, totals, t, lang, reference, paymentMethod || undefined, receiptName) };
}

function apiErrorStatus(error: unknown): number {
  if (error && typeof error === "object" && "status" in error) return Number(error.status) || 0;
  return 0;
}

function apiErrorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("data" in error)) return "";
  const data = error.data;
  return data && typeof data === "object" && "error" in data && typeof data.error === "string"
    ? data.error
    : "";
}

export async function copyCheckoutMessage(
  message: string,
  writeText: (value: string) => Promise<void>,
): Promise<"ok" | "err"> {
  try {
    await writeText(message);
    return "ok";
  } catch {
    return "err";
  }
}

export function createCheckoutCopyFeedback(
  setCopy: (result: "idle" | "ok" | "err") => void,
  scheduleReset: (callback: () => void) => void = (callback) => window.setTimeout(callback, 2500),
) {
  let latestAttempt = 0;

  return {
    invalidate() {
      latestAttempt += 1;
    },
    async copy(message: string, writeText: (value: string) => Promise<void>) {
      const attempt = ++latestAttempt;
      const result = await copyCheckoutMessage(message, writeText);
      if (attempt !== latestAttempt) return result;

      setCopy(result);
      if (result === "ok") {
        scheduleReset(() => {
          if (attempt === latestAttempt) setCopy("idle");
        });
      }
      return result;
    },
  };
}

export default function Checkout() {
  const { t, lang } = useI18n();
  const [, setLocation] = useLocation();
  usePageMeta(t.meta.checkoutTitle, t.meta.checkoutDesc, t.meta.suffix);
  const { lines, knownSubtotal, unpricedCount, total, removeMany } = useCart();
  const [f, setF] = useState<Fields>({ name: "", phone: "", email: "", note: "", paymentTime: "" });
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod | "">("");
  const [acct, setAcct] = useState<Record<string, Acct>>({});
  const [receipt, setReceipt] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [copy, setCopy] = useState<"idle" | "ok" | "err">("idle");
  const [paymentCopy, setPaymentCopy] = useState<"idle" | "ok" | "err">("idle");
  const copyFeedback = useRef<ReturnType<typeof createCheckoutCopyFeedback> | null>(null);
  if (!copyFeedback.current) copyFeedback.current = createCheckoutCopyFeedback(setCopy);
  const [tracking, setTracking] = useState<CreatedRequest | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const submitInFlight = useRef(false);
  const temporaryReference = useRef(createTemporaryOrderReference());
  const paymentSettingsQuery = useGetOrderPaymentMethods({
    query: { staleTime: 60_000 },
    request: { cache: "no-store" },
  });
  const selectedPaymentDetails = paymentSettingsQuery.data?.methods.find((entry) => entry.method === paymentMethod);

  // Invalidate a prepared message whenever the cart or language changes (inputs handled in setters).
  const sig = checkoutCartSignature(lines, lang);
  const firstSig = useRef(sig);
  const requestRevision = useRef(0);
  useEffect(() => {
    const changed = invalidateCheckoutForCartChange(firstSig.current, sig, () => {
      requestRevision.current += 1;
      copyFeedback.current?.invalidate();
      setMessage(null);
      setCopy("idle");
    });
    if (!changed) return;
    firstSig.current = sig;
    setTouched({});
    // Re-localize visible errors without wiping user input.
    setErrors((prev) => (Object.values(prev).some(Boolean) ? validate(f, lines, acct, t, lang, paymentMethod) : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  useEffect(() => {
    if (!receipt || !receipt.type.startsWith("image/")) {
      setReceiptPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(receipt);
    setReceiptPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [receipt]);

  const invalidate = () => {
    requestRevision.current += 1;
    copyFeedback.current?.invalidate();
    setMessage(null);
    setSubmissionError("");
    setCopy("idle");
    setPaymentCopy("idle");
  };
  const touch = (k: string) => { if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined })); invalidate(); };
  const blur = (k: string) => setTouched((p) => ({ ...p, [k]: true }));
  const choosePaymentMethod = (method: OrderPaymentMethod) => {
    setPaymentMethod(method);
    setErrors((previous) => ({ ...previous, paymentMethod: undefined }));
    invalidate();
  };
  const set = (k: keyof Fields) => {
    const edit = createCheckoutEditHandler((value: string) => setF((p) => ({ ...p, [k]: value })), () => touch(k));
    return (e: { target: { value: string } }) => edit(e.target.value);
  };
  const setA = (key: string, i: number, k: keyof Acct) => {
    const edit = createCheckoutEditHandler((value: string) => {
      setAcct((p) => ({ ...p, [key]: { ...(p[key] ?? { id: "", server: "", platform: "" }), [k]: value } }));
    }, () => touch(`${k}-${i}`));
    return (e: { target: { value: string } }) => edit(e.target.value);
  };

  const copyPaymentDetails = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setPaymentCopy("ok");
    } catch {
      setPaymentCopy("err");
    }
  };

  const uploadReceiptForOrder = async (order: CreatedRequest, file: File) => {
    const upload = await requestCustomerOrderProofUpload(
      order.reference,
      { name: file.name, size: file.size, contentType: file.type as "image/jpeg" | "image/png" | "image/webp" | "application/pdf" },
      { headers: { "X-Order-Access-Token": order.trackingToken }, cache: "no-store" },
    );
    const uploaded = await fetch(upload.uploadURL, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!uploaded.ok) throw new Error("receipt_upload_failed");
    await completeCustomerOrderProofUpload(order.reference, {
      headers: { "X-Order-Access-Token": order.trackingToken },
      cache: "no-store",
    });
  };

  const copyDraftMessage = async () => {
    const result = prepareCheckout(
      f,
      lines,
      acct,
      { known: knownSubtotal, unpriced: unpricedCount, total },
      t,
      lang,
      paymentMethod,
      temporaryReference.current,
      receipt?.name,
    );
    setErrors(result.errors);
    const first = Object.keys(result.errors).find((key) => result.errors[key]);
    if (first) {
      document.getElementById(`co-${first}`)?.focus();
      return;
    }
    if (!result.message) return;
    setMessage(result.message);
    await copyFeedback.current?.copy(result.message, (value) => navigator.clipboard.writeText(value));
  };

  const submitOrder = async () => {
    if (submitInFlight.current || isSubmitting) return;
    setSubmissionError("");
    if (tracking) {
      if (!receipt || tracking.proofUploaded) {
        setLocation(tracking.trackingPath);
        return;
      }
      submitInFlight.current = true;
      setIsSubmitting(true);
      try {
        await uploadReceiptForOrder(tracking, receipt);
        setTracking({ ...tracking, proofUploaded: true });
        setLocation(tracking.trackingPath);
      } catch {
        setSubmissionError(t.checkout.receiptUploadFailed);
      } finally {
        submitInFlight.current = false;
        setIsSubmitting(false);
      }
      return;
    }
    const result = prepareCheckout(
      f,
      lines,
      acct,
      { known: knownSubtotal, unpriced: unpricedCount, total },
      t,
      lang,
      paymentMethod,
      temporaryReference.current,
      receipt?.name,
    );
    setErrors(result.errors);
    const first = Object.keys(result.errors).find((k) => result.errors[k]);
    if (first) { document.getElementById(`co-${first}`)?.focus(); return; }
    if (!paymentMethod) return;

    submitInFlight.current = true;
    setIsSubmitting(true);
    setSubmissionError("");
    copyFeedback.current?.invalidate();
    setCopy("idle");
    const submittedCartKeys = lines.map((line) => line.key);
    let savedOrder: CreatedRequest | null = null;
    try {
      const created = await createCustomerOrder(buildCustomerOrderInput(
        f,
        lines,
        acct,
        { known: knownSubtotal, unpriced: unpricedCount, total },
        lang,
        paymentMethod,
      ));
      const trackingPath = buildOrderTrackingPath(created.reference, created.trackingToken);
      savedOrder = {
        reference: created.reference,
        trackingPath,
        trackingToken: created.trackingToken,
        proofUploaded: false,
      };
      setTracking(savedOrder);
      saveOrderTrackingLink(created.reference, created.trackingToken);
      removeMany(submittedCartKeys);

      if (receipt) {
        await uploadReceiptForOrder(savedOrder, receipt);
        savedOrder = { ...savedOrder, proofUploaded: true };
        setTracking(savedOrder);
      }
      setLocation(trackingPath);
    } catch (cause) {
      if (savedOrder) {
        setSubmissionError(t.checkout.receiptUploadFailed);
      } else {
        setSubmissionError(
          apiErrorStatus(cause) === 429 || apiErrorCode(cause) === "too_many_orders"
            ? t.orders.rateLimitError
            : t.orders.createError,
        );
      }
    } finally {
      submitInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void submitOrder();
  };

  const chooseReceipt = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (!file) return;
    const invalid = validateReceiptFile(file);
    if (invalid) {
      setReceiptError(invalid === "too_large" ? t.checkout.receiptTooLarge : t.checkout.receiptUnsupported);
      return;
    }
    setReceipt(file);
    setReceiptError("");
    invalidate();
  };

  const removeReceipt = () => {
    setReceipt(null);
    setReceiptPreview("");
    setReceiptError("");
    invalidate();
  };

  if (lines.length === 0) return <EmptyState title={t.checkout.empty} body={t.checkout.emptyBody} cta={t.cart.browse} testId="empty-checkout" />;

  const ctl = (k: string, extra = "") => ({
    id: `co-${k}`, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `co-${k}-err` : undefined,
    "data-testid": `input-${k}`, className: `${inputCls} ${errors[k] ? "border-destructive" : "border-input"} ${extra}`,
    disabled: isSubmitting || Boolean(tracking),
  });
  const err = (k: string) => errors[k] && <p id={`co-${k}-err`} role="alert" className="mt-1.5 text-xs font-semibold text-destructive">{errors[k]}</p>;
  const hasErr = Object.values(errors).some(Boolean);

  return (
    <>
      <PageHead eyebrow={t.checkout.eyebrow} title={t.checkout.title}>{t.checkout.sub}</PageHead>
      <div className="mx-auto grid max-w-6xl gap-8 px-5 pt-8 lg:grid-cols-[1fr_380px]">
        <form onSubmit={submit} noValidate className="space-y-6" aria-label={t.checkout.eyebrow}>
          <section className="soft-card rounded-[1.8rem] p-5 md:p-6">
            <h2 className="text-2xl">{t.checkout.details}</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="co-name" className="text-sm font-bold">
                  {t.checkout.name} <span aria-hidden="true" className="text-destructive">*</span>
                </label>
                <input
                  {...ctl("name")}
                  type="text"
                  autoComplete="nickname"
                  maxLength={80}
                  required
                  placeholder={t.checkout.namePh}
                  aria-describedby={`co-name-hint${errors.name ? " co-name-err" : ""}`}
                  value={f.name}
                  onChange={set("name")}
                  onBlur={() => blur("name")}
                />
                <p id="co-name-hint" className="mt-1 text-xs text-muted-foreground">{t.checkout.nameHint}</p>
                {err("name")}
              </div>
              <div>
                <label htmlFor="co-phone" className="text-sm font-bold">
                  {t.checkout.phone} <span className="font-normal text-muted-foreground">{t.checkout.optional}</span>
                </label>
                <input {...ctl("phone")} dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder={t.checkout.phonePh} value={f.phone} onChange={set("phone")} style={{ textAlign: lang === "ar" ? "right" : "left" }} />
                <p className="mt-1 text-xs text-muted-foreground">{t.checkout.phonePrivacyNote}</p>
                {err("phone")}
              </div>
              <div>
                <label htmlFor="co-email" className="text-sm font-bold">
                  {t.checkout.email} <span className="font-normal text-muted-foreground">{t.checkout.optional}</span>
                </label>
                <input {...ctl("email")} type="email" autoComplete="email" maxLength={254}
                  placeholder={t.checkout.emailPh} value={f.email} onChange={set("email")}
                  aria-describedby={`co-email-hint${errors.email ? " co-email-err" : ""}`} />
                <p id="co-email-hint" className="mt-1 text-xs text-muted-foreground">{t.checkout.emailHint}</p>
                {err("email")}
              </div>
            </div>
          </section>

          <fieldset className="soft-card rounded-[1.8rem] p-5 md:p-6">
            <legend className="px-1 text-2xl font-serif text-[hsl(var(--wine))]">
              {t.checkout.channelTitle} <span aria-hidden="true" className="text-destructive">*</span>
            </legend>
            <p className="mt-2 text-xs text-muted-foreground">{t.checkout.channelHint}</p>
            <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-[hsl(var(--rose))] bg-secondary px-4 py-3 text-sm font-bold text-[hsl(var(--wine))]">
              <input type="radio" name="submissionChannel" value="website" required defaultChecked
                className="h-4 w-4 accent-[hsl(var(--rose))]" data-testid="radio-submission-channel-website" />
              <span>{t.checkout.websiteSubmissionLabel}</span>
            </label>
          </fieldset>

          <fieldset className="soft-card rounded-[1.8rem] p-5 md:p-6" aria-describedby={errors.paymentMethod ? "co-paymentMethod-err" : undefined}>
            <legend tabIndex={-1} className="px-1 text-2xl font-serif text-[hsl(var(--wine))]">
              {t.checkout.paymentMethod} <span aria-hidden="true" className="text-destructive">*</span>
            </legend>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {ORDER_PAYMENT_METHODS.map((method) => (
                <label key={method} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-bold transition ${
                  paymentMethod === method
                    ? "border-[hsl(var(--rose))] bg-secondary text-[hsl(var(--wine))]"
                    : errors.paymentMethod ? "border-destructive bg-card" : "border-input bg-card hover:border-[hsl(var(--rose))]"
                }`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={method}
                    checked={paymentMethod === method}
                    required
                    disabled={isSubmitting || Boolean(tracking)}
                    aria-invalid={Boolean(errors.paymentMethod)}
                    aria-describedby={errors.paymentMethod ? "co-paymentMethod-err" : undefined}
                    id={method === ORDER_PAYMENT_METHODS[0] ? "co-paymentMethod" : `co-paymentMethod-${method}`}
                    onChange={() => choosePaymentMethod(method)}
                    className="h-4 w-4 accent-[hsl(var(--rose))]"
                  />
                  <span>{t.checkout.paymentOptions[method]}</span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{t.checkout.paymentMethodNote}</p>
            {errors.paymentMethod && (
              <p id="co-paymentMethod-err" role="alert" className="mt-2 text-xs font-semibold text-destructive">
                {errors.paymentMethod}
              </p>
            )}
            {paymentMethod && (
              <div className="mt-4 rounded-2xl border border-border bg-background/70 p-4" data-testid="payment-instructions">
                <h2 className="text-sm font-bold text-[hsl(var(--wine))]">
                  {t.checkout.paymentDetails} · {t.checkout.paymentOptions[paymentMethod]}
                </h2>
                {paymentSettingsQuery.isLoading ? (
                  <p className="mt-2 text-sm text-muted-foreground">{t.orders.loading}</p>
                ) : selectedPaymentDetails?.accountDetails ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <code className="min-w-0 flex-1 break-all rounded-xl bg-card px-3 py-2 text-sm" dir="ltr">
                      <bdi>{selectedPaymentDetails.accountDetails}</bdi>
                    </code>
                    <button type="button" onClick={() => void copyPaymentDetails(selectedPaymentDetails.accountDetails)}
                      className="btn-outline inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold"
                      data-testid="button-copy-payment-details">
                      <Copy className="h-4 w-4" />{paymentCopy === "ok" ? t.checkout.copied : t.checkout.copyPaymentDetails}
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">{t.checkout.paymentDetailsUnavailable}</p>
                )}
                {selectedPaymentDetails?.instructions && (
                  <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                    <span className="font-semibold text-[hsl(var(--wine))]">{t.checkout.paymentInstructions}: </span>
                    {selectedPaymentDetails.instructions}
                  </p>
                )}
                {paymentMethod === "baridimob" && (
                  <div className="mt-4 rounded-xl border border-border bg-secondary/60 p-3" data-testid="baridimob-receipt-email">
                    <p className="text-sm font-bold text-[hsl(var(--wine))]">My Email</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <a href={`mailto:${BARIDIMOB_RECEIPT_EMAIL}`} dir="ltr" className="break-all text-sm font-semibold underline decoration-[hsl(var(--rose))] underline-offset-4">
                        {BARIDIMOB_RECEIPT_EMAIL}
                      </a>
                      <button type="button" onClick={() => void copyPaymentDetails(BARIDIMOB_RECEIPT_EMAIL)}
                        className="btn-outline inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold"
                        data-testid="button-copy-baridimob-email">
                        <Copy className="h-4 w-4" />{t.checkout.copyPaymentDetails}
                      </button>
                    </div>
                  </div>
                )}
                {paymentCopy !== "idle" && (
                  <p role="status" aria-live="polite" className={`mt-2 text-xs ${paymentCopy === "ok" ? "text-emerald-700" : "text-destructive"}`}>
                    {paymentCopy === "ok" ? t.checkout.paymentDetailsCopied : t.checkout.paymentDetailsCopyFailed}
                  </p>
                )}
              </div>
            )}
          </fieldset>

          <section className="soft-card rounded-[1.8rem] p-5 md:p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="co-paymentTime" className="text-sm font-bold">
                  {t.checkout.paymentTime} <span aria-hidden="true" className="text-destructive">*</span>
                </label>
                <input {...ctl("paymentTime")} type="time" required value={f.paymentTime}
                  onChange={set("paymentTime")} onBlur={() => blur("paymentTime")} />
                <p className="mt-1 text-xs text-muted-foreground">{t.checkout.paymentTimeHint}</p>
                {err("paymentTime")}
              </div>
              <div>
                <span className="text-sm font-bold">{t.checkout.receiptLabel} <span className="font-normal text-muted-foreground">{t.checkout.receiptOptional}</span></span>
                <label htmlFor="co-payment-receipt"
                  className="btn-outline mt-1.5 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold">
                  <Upload className="h-4 w-4" />{t.checkout.receiptChoose}
                </label>
                <input id="co-payment-receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                  onChange={chooseReceipt} disabled={isSubmitting || Boolean(tracking)}
                  className="sr-only" data-testid="input-payment-receipt" />
                <p className="mt-1 text-xs text-muted-foreground">{t.checkout.receiptUploadHint}</p>
                {receipt && (
                  <div className="mt-3 flex items-center gap-3 rounded-2xl bg-background/70 p-3" data-testid="selected-payment-receipt">
                    {receiptPreview ? (
                      <img src={receiptPreview} alt={receipt.name} className="h-14 w-14 rounded-xl object-cover" />
                    ) : (
                      <span className="grid h-14 w-14 place-items-center rounded-xl bg-secondary text-[hsl(var(--wine))]"><FileText className="h-6 w-6" /></span>
                    )}
                    <span className="min-w-0 flex-1 break-all text-xs font-semibold">{receipt.name}</span>
                    {!tracking && (
                      <button type="button" onClick={removeReceipt} disabled={isSubmitting}
                        aria-label={t.checkout.receiptRemove} title={t.checkout.receiptRemove}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-destructive"
                        data-testid="button-remove-payment-receipt">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                )}
                {receiptError && <p role="alert" className="mt-2 text-xs font-semibold text-destructive">{receiptError}</p>}
              </div>
            </div>
          </section>

          <section className="soft-card rounded-[1.8rem] p-5 md:p-6">
            <h2 className="text-2xl">{t.checkout.accounts}</h2>
            <p className="mt-1 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-[hsl(var(--rose))]" />{t.checkout.accountsNote}</p>
            <div className="mt-5 space-y-4">
              {lines.map((l, i) => {
                const a = acct[l.key] ?? { id: "", server: "", platform: "" };
                const s = l.game.server;
                const idKey = `id-${i}`;
                const idRule = getPlayerIdRule(l.game.slug);
                const idHasValue = !!a.id.trim();
                const idValid = isPlayerIdValid(l.game.slug, a.id);
                const idTouched = !!touched[idKey];
                const idErrorVisible = !!errors[idKey] || (idTouched && (!idHasValue || !idValid || SECRET.test(a.id)));
                const idFeedback = errors[idKey]
                  ?? (SECRET.test(a.id) ? t.checkout.errSecret
                    : !idHasValue ? (idTouched ? t.checkout.errId(l.game.accountLabel[lang]) : t.checkout.idFormatHint(idRule.format[lang]))
                      : idValid ? t.checkout.idFormatValid
                        : idTouched ? t.checkout.errIdFormat(idRule.format[lang]) : t.checkout.idFormatHint(idRule.format[lang]));
                const serverKey = `server-${i}`;
                const serverRule = s?.kind === "text" ? getTextServerRule(l.game.slug) : null;
                const serverHasValue = !!a.server.trim();
                const serverValid = s ? isServerValueValid(l.game.slug, s, a.server) : false;
                const serverTouched = !!touched[serverKey];
                const serverErrorVisible = !!errors[serverKey] || (!!s && serverTouched && (!serverHasValue || !serverValid));
                const serverFormat = serverRule?.format[lang] ?? "";
                const serverHint = s?.kind === "select"
                  ? t.checkout.serverSelectHint
                  : t.checkout.serverFormatHint(serverFormat);
                const serverFeedback = s
                  ? errors[serverKey]
                    ?? (!serverHasValue ? (serverTouched ? t.checkout.errServer(s.label[lang]) : serverHint)
                      : serverValid ? t.checkout.serverFormatValid
                        : serverTouched
                          ? s.kind === "select" ? t.checkout.errServer(s.label[lang]) : t.checkout.errServerFormat(serverFormat)
                          : serverHint)
                  : "";
                const platform = l.game.platform;
                const platformKey = `platform-${i}`;
                const platformHasValue = !!a.platform;
                const platformValid = platform ? isServerValueValid(l.game.slug, platform, a.platform) : false;
                const platformErrorVisible = !!errors[platformKey] || (!!platform && touched[platformKey] && !platformValid);
                const platformFeedback = platform
                  ? errors[platformKey]
                    ?? (!platformHasValue
                      ? (touched[platformKey] ? t.checkout.errServer(platform.label[lang]) : t.checkout.platformSelectHint)
                      : platformValid ? t.checkout.serverFormatValid : t.checkout.errServer(platform.label[lang]))
                  : "";
                return (
                  <fieldset key={l.key} className="rounded-[1.4rem] border border-border bg-background/60 p-4" data-testid={`fieldset-account-${l.pkg.id}`}>
                    <legend className="px-2 font-bold text-[hsl(var(--wine))]"><bdi>{l.game.name}</bdi> <span className="text-xs font-semibold text-muted-foreground">{amountLabel(l.game, l.pkg, lang)} × <bdi>{l.qty}</bdi></span></legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor={`co-id-${i}`} className="text-sm font-bold">{l.game.accountLabel[lang]}</label>
                        <input
                          {...ctl(idKey, idErrorVisible ? "border-destructive" : "")}
                          required
                          dir="ltr"
                          inputMode={idRule.inputMode}
                          autoComplete="off"
                          autoCapitalize="none"
                          placeholder={l.game.accountPlaceholder[lang]}
                          value={a.id}
                          onChange={setA(l.key, i, "id")}
                          onBlur={() => blur(idKey)}
                          aria-invalid={idErrorVisible}
                          aria-describedby={`co-${idKey}-status`}
                          style={{ textAlign: lang === "ar" ? "right" : "left" }}
                        />
                        <p className="mt-1 text-xs text-muted-foreground">{l.game.accountHint[lang]}</p>
                        <p id={`co-${idKey}-status`} role={idErrorVisible ? "alert" : "status"} aria-live="polite"
                          className={`mt-1.5 text-xs font-semibold ${idErrorVisible ? "text-destructive" : idHasValue && idValid ? "text-[hsl(var(--wine))]" : "text-muted-foreground"}`}
                          data-testid={`status-id-format-${l.game.slug}-${i}`}>
                          {idFeedback}
                        </p>
                      </div>
                      {s && (
                        <div>
                          <label htmlFor={`co-server-${i}`} className="text-sm font-bold">{s.label[lang]}</label>
                          {s.kind === "select" ? (
                            <select
                              {...ctl(serverKey, serverErrorVisible ? "border-destructive" : "")}
                              required
                              value={a.server}
                              onChange={setA(l.key, i, "server")}
                              onBlur={() => blur(serverKey)}
                              aria-invalid={serverErrorVisible}
                              aria-describedby={`co-${serverKey}-status`}
                            >
                              <option value="">{t.checkout.choose(s.label[lang])}</option>
                              {s.options.map((o) => <option key={o.value} value={o.value}>{o.label[lang]}</option>)}
                            </select>
                          ) : (
                            <>
                              <input
                                {...ctl(serverKey, serverErrorVisible ? "border-destructive" : "")}
                                required
                                inputMode={serverRule?.inputMode}
                                autoComplete="off"
                                placeholder={s.placeholder[lang]}
                                value={a.server}
                                onChange={setA(l.key, i, "server")}
                                onBlur={() => blur(serverKey)}
                                aria-invalid={serverErrorVisible}
                                aria-describedby={`co-${serverKey}-status`}
                              />
                              {s.hint && <p className="mt-1 text-xs text-muted-foreground">{s.hint[lang]}</p>}
                            </>
                          )}
                          <p id={`co-${serverKey}-status`} role={serverErrorVisible ? "alert" : "status"} aria-live="polite"
                            className={`mt-1.5 text-xs font-semibold ${serverErrorVisible ? "text-destructive" : serverHasValue && serverValid ? "text-[hsl(var(--wine))]" : "text-muted-foreground"}`}
                            data-testid={`status-server-format-${l.game.slug}-${i}`}>
                            {serverFeedback}
                          </p>
                        </div>
                      )}
                      {platform?.kind === "select" && (
                        <div>
                          <label htmlFor={`co-platform-${i}`} className="text-sm font-bold">{platform.label[lang]}</label>
                          <select
                            {...ctl(platformKey, platformErrorVisible ? "border-destructive" : "")}
                            required
                            value={a.platform}
                            onChange={setA(l.key, i, "platform")}
                            onBlur={() => blur(platformKey)}
                            aria-invalid={platformErrorVisible}
                            aria-describedby={`co-${platformKey}-status`}
                          >
                            <option value="">{t.checkout.choose(platform.label[lang])}</option>
                            {platform.options.map((o) => <option key={o.value} value={o.value}>{o.label[lang]}</option>)}
                          </select>
                          <p id={`co-${platformKey}-status`} role={platformErrorVisible ? "alert" : "status"} aria-live="polite"
                            className={`mt-1.5 text-xs font-semibold ${platformErrorVisible ? "text-destructive" : platformHasValue && platformValid ? "text-[hsl(var(--wine))]" : "text-muted-foreground"}`}
                            data-testid={`status-platform-${l.game.slug}-${i}`}>
                            {platformFeedback}
                          </p>
                        </div>
                      )}
                    </div>
                    {l.game.note && <p className="mt-3 rounded-xl bg-secondary p-2.5 text-xs text-[hsl(var(--wine))]">{l.game.note[lang]}</p>}
                  </fieldset>
                );
              })}
            </div>
          </section>

          <div>
            <label htmlFor="co-note" className="text-sm font-bold">{t.checkout.notes} <span className="font-normal text-muted-foreground">{t.checkout.optional}</span></label>
            <textarea {...ctl("note", "h-auto py-3")} rows={3} placeholder={t.checkout.notesPh} value={f.note} onChange={set("note")} />{err("note")}
          </div>
          <p className="text-xs text-muted-foreground">{t.checkout.privacy}</p>
          {hasErr && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive" data-testid="status-form-errors">{t.checkout.errSummary}</p>}
          <section className="soft-card rounded-[1.8rem] p-5 md:p-6" aria-labelledby="copy-message-title">
            <h2 id="copy-message-title" className="text-lg font-bold text-[hsl(var(--wine))]">{t.checkout.copy}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t.checkout.copyBeforeSubmit}</p>
            <button type="button" onClick={() => void copyDraftMessage()} disabled={isSubmitting || Boolean(tracking)}
              data-testid="button-copy-order-message"
              className="btn-outline mt-3 inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold disabled:opacity-60">
              <Copy className="h-4 w-4" />{copy === "ok" ? t.checkout.copied : t.checkout.copy}
            </button>
            {copy === "ok" && <p role="status" aria-live="polite" className="mt-2 text-sm font-semibold text-emerald-700" data-testid="status-copy-order-success">{t.checkout.copySuccess}</p>}
            {copy === "err" && <p role="status" aria-live="polite" className="mt-2 text-xs text-destructive">{t.checkout.copyFail}</p>}
            {message && <pre dir={lang === "ar" ? "rtl" : "ltr"} className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-card p-4 font-sans text-xs" data-testid="text-order-message">{message}</pre>}
          </section>

          {submissionError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive" data-testid="status-order-request-error">{submissionError}</p>}
          {tracking && (
            <div className="soft-card rounded-2xl p-4" role="status" data-testid="status-order-tracking">
              <p className="text-sm font-semibold text-[hsl(var(--wine))]">{t.checkout.requestSaved}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t.orders.orderReference}: <bdi dir="ltr">{tracking.reference}</bdi></p>
              {receipt && <p className="mt-2 text-xs text-muted-foreground">{tracking.proofUploaded ? t.orders.paymentProofReceived : t.orders.paymentProofMissing}</p>}
              <Link href={tracking.trackingPath} className="mt-3 inline-flex text-sm font-bold text-[hsl(var(--rose))]" data-testid="link-order-status">
                {t.orders.statusLinkLabel} →
              </Link>
            </div>
          )}

          <button type="submit" disabled={isSubmitting}
            data-testid="button-submit-order"
            className="btn-rose flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 font-bold transition hover:-translate-y-0.5 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60">
            {isSubmitting
              ? t.checkout.submitting
              : tracking && receipt && !tracking.proofUploaded
                ? t.checkout.retryReceipt
                : tracking ? t.checkout.continueToTracking : t.checkout.submit}
          </button>
        </form>

        <aside className="soft-card h-fit rounded-[1.8rem] p-6 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between"><h2 className="text-2xl">{t.checkout.summary}</h2><Link href="/cart" className="text-sm font-bold text-[hsl(var(--rose))]" data-testid="link-edit-cart">{t.checkout.edit}</Link></div>
          <ul className="mt-5 space-y-4">
            {lines.map((l) => (
              <li key={l.key} className="flex items-center gap-3">
                <img src={img(l.game.image)} alt="" className="h-14 w-12 rounded-xl object-cover" />
                <div className="min-w-0 flex-1 text-sm"><p className="truncate font-bold leading-tight"><bdi>{l.game.name}</bdi></p><p className="text-xs text-muted-foreground">{amountLabel(l.game, l.pkg, lang)} · <bdi>{l.qty} × {priceLabel(l.unit, lang)}</bdi></p></div>
                <p className="text-end text-xs font-bold"><bdi>{l.lineTotal === null ? t.price.onRequestShort : formatDZD(l.lineTotal, lang)}</bdi></p>
              </li>
            ))}
          </ul>
          <div className="mt-6 border-t border-border pt-4"><TotalsList testPrefix="text-checkout" /></div>
        </aside>
      </div>
    </>
  );
}
