import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Copy, RotateCcw, ShieldCheck } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import { useCart, type ResolvedLine } from "@/lib/cart";
import { useI18n, type Lang } from "@/lib/i18n";
import type { Dict } from "@/lib/dict";
import { amountLabel, formatDZD, normalizeDzPhone, priceLabel, usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { TotalsList } from "@/components/shop/totals";
import { EmptyState } from "./cart";
import { img, waLink } from "@/config";
import {
  getPlayerIdRule,
  getTextServerRule,
  isPlayerIdValid,
  isServerValueValid,
  normalizePlayerId,
  normalizeServerValue,
} from "@/lib/player-id-validation";

type Fields = { name: string; phone: string; note: string };
type Acct = { id: string; server: string; platform: string };
type Errors = Record<string, string | undefined>;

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

function validate(f: Fields, lines: ResolvedLine[], acct: Record<string, Acct>, t: Dict, lang: Lang): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = t.checkout.errName;
  if (!normalizeDzPhone(f.phone)) e.phone = t.checkout.errPhone;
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

export function buildMessage(lines: ResolvedLine[], f: Fields, acct: Record<string, Acct>, totals: { known: number; unpriced: number; total: number | null }, t: Dict, lang: Lang) {
  const m = t.checkout.msg;
  const out = [m.hello, ""];
  lines.forEach((l, i) => {
    const a = acct[l.key] ?? { id: "", server: "", platform: "" };
    out.push(`${i + 1}. ${l.game.name} — ${amountLabel(l.game, l.pkg, lang)}`);
    out.push(`   ${m.qty}: ${l.qty} | ${m.unit}: ${priceLabel(l.unit, lang)} | ${m.line}: ${l.lineTotal === null ? t.price.onRequest : formatDZD(l.lineTotal, lang)}`);
    out.push(`   ${l.game.accountLabel[lang]}: ${normalizePlayerId(l.game.slug, a.id)}`);
    if (l.game.server) out.push(`   ${l.game.server.label[lang]}: ${fieldDisplay(l.game.slug, l.game.server, a.server, lang)}`);
    if (l.game.platform) out.push(`   ${l.game.platform.label[lang]}: ${fieldDisplay(l.game.slug, l.game.platform, a.platform, lang)}`);
    out.push("");
  });
  if (totals.unpriced > 0) {
    if (totals.known > 0) out.push(`${m.known}: ${formatDZD(totals.known, lang)}`);
    out.push(m.unpriced(totals.unpriced), `${m.total}: ${m.tbc}`);
  } else if (totals.total !== null) out.push(`${m.total}: ${formatDZD(totals.total, lang)}`);
  out.push(m.status, "", m.customer, `${m.name}: ${f.name.trim()}`, `${m.phone}: ${normalizeDzPhone(f.phone)}`);
  if (f.note.trim()) out.push(`${m.notes}: ${f.note.trim()}`);
  out.push("", m.outro);
  return out.join("\n");
}

export function submitCheckout(
  f: Fields,
  lines: ResolvedLine[],
  acct: Record<string, Acct>,
  totals: { known: number; unpriced: number; total: number | null },
  t: Dict,
  lang: Lang,
  openWhatsApp: (url: string) => void,
): { errors: Errors; message?: string } {
  const errors = validate(f, lines, acct, t, lang);
  if (Object.values(errors).some(Boolean)) return { errors };

  const message = buildMessage(lines, f, acct, totals, t, lang);
  openWhatsApp(waLink(message));
  return { errors, message };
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

export default function Checkout() {
  const { t, lang } = useI18n();
  usePageMeta(t.meta.checkoutTitle, t.meta.checkoutDesc, t.meta.suffix);
  const { lines, knownSubtotal, unpricedCount, total } = useCart();
  const [f, setF] = useState<Fields>({ name: "", phone: "", note: "" });
  const [acct, setAcct] = useState<Record<string, Acct>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [copy, setCopy] = useState<"idle" | "ok" | "err">("idle");

  // Invalidate a prepared message whenever the cart or language changes (inputs handled in setters).
  const sig = checkoutCartSignature(lines, lang);
  const firstSig = useRef(sig);
  useEffect(() => {
    const changed = invalidateCheckoutForCartChange(firstSig.current, sig, () => {
      setMessage(null);
      setCopy("idle");
    });
    if (!changed) return;
    firstSig.current = sig;
    setTouched({});
    // Re-localize visible errors without wiping user input.
    setErrors((prev) => (Object.values(prev).some(Boolean) ? validate(f, lines, acct, t, lang) : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const invalidate = () => { setMessage(null); setCopy("idle"); };
  const touch = (k: string) => { if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined })); invalidate(); };
  const blur = (k: string) => setTouched((p) => ({ ...p, [k]: true }));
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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const result = submitCheckout(
      f,
      lines,
      acct,
      { known: knownSubtotal, unpriced: unpricedCount, total },
      t,
      lang,
      (url) => window.open(url, "_blank", "noopener,noreferrer"),
    );
    setErrors(result.errors);
    const first = Object.keys(result.errors).find((k) => result.errors[k]);
    if (first) { document.getElementById(`co-${first}`)?.focus(); return; }
    setMessage(result.message ?? null); setCopy("idle");
  };

  const doCopy = async () => {
    if (!message) return;
    const result = await copyCheckoutMessage(message, (value) => navigator.clipboard.writeText(value));
    setCopy(result);
    if (result === "ok") window.setTimeout(() => setCopy("idle"), 2500);
  };

  if (lines.length === 0) return <EmptyState title={t.checkout.empty} body={t.checkout.emptyBody} cta={t.cart.browse} testId="empty-checkout" />;

  const ctl = (k: string, extra = "") => ({
    id: `co-${k}`, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `co-${k}-err` : undefined,
    "data-testid": `input-${k}`, className: `${inputCls} ${errors[k] ? "border-destructive" : "border-input"} ${extra}`,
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
              <div><label htmlFor="co-name" className="text-sm font-bold">{t.checkout.name}</label><input {...ctl("name")} autoComplete="name" placeholder={t.checkout.namePh} value={f.name} onChange={set("name")} />{err("name")}</div>
              <div><label htmlFor="co-phone" className="text-sm font-bold">{t.checkout.phone}</label><input {...ctl("phone")} dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder={t.checkout.phonePh} value={f.phone} onChange={set("phone")} style={{ textAlign: lang === "ar" ? "right" : "left" }} />{err("phone")}</div>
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
          <button type="submit" data-testid="button-send-whatsapp" className="btn-rose flex h-14 w-full items-center justify-center gap-2 rounded-full font-bold transition hover:-translate-y-0.5 active:scale-[0.99]">
            <SiWhatsapp className="h-5 w-5" /> {t.checkout.submit}
          </button>

          {message && (
            <div className="rise rounded-[1.8rem] border border-primary/50 bg-secondary p-5 md:p-6" role="status" data-testid="status-whatsapp">
              <p className="font-serif text-2xl text-[hsl(var(--wine))]">{t.checkout.readyTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t.checkout.readyBody}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={waLink(message)} target="_blank" rel="noopener noreferrer" data-testid="link-reopen-whatsapp" className="btn-rose inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold"><RotateCcw className="h-4 w-4" /> {t.checkout.reopen}</a>
                <button type="button" onClick={doCopy} data-testid="button-copy-order" className="btn-outline inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold"><Copy className="h-4 w-4" /> {copy === "ok" ? t.checkout.copied : t.checkout.copy}</button>
              </div>
              <p aria-live="polite" className="mt-2 text-xs font-semibold text-destructive">{copy === "err" ? t.checkout.copyFail : ""}</p>
              <pre dir={lang === "ar" ? "rtl" : "ltr"} className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-card p-4 font-sans text-xs" data-testid="text-order-message">{message}</pre>
            </div>
          )}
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
