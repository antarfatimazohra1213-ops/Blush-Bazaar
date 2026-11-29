import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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

type Fields = { name: string; phone: string; note: string };
type Acct = { id: string; server: string };
type Errors = Record<string, string | undefined>;

const inputCls = "mt-1.5 h-12 w-full rounded-2xl border bg-card px-4 text-base outline-none transition focus:border-[hsl(var(--rose))] md:text-sm";
const SECRET = /password|passcode|mot de passe|otp|token|كلمة (?:ال)?(?:مرور|سر)|رمز التحقق/i;

function validate(f: Fields, lines: ResolvedLine[], acct: Record<string, Acct>, t: Dict, lang: Lang): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = t.checkout.errName;
  if (!normalizeDzPhone(f.phone)) e.phone = t.checkout.errPhone;
  lines.forEach((l, i) => {
    const a = acct[l.key] ?? { id: "", server: "" };
    if (a.id.trim().length < 2) e[`id-${i}`] = t.checkout.errId(l.game.accountLabel[lang]);
    else if (SECRET.test(a.id)) e[`id-${i}`] = t.checkout.errSecret;
    if (l.game.server && !a.server.trim()) e[`server-${i}`] = t.checkout.errServer(l.game.server.label[lang]);
  });
  if (SECRET.test(f.note)) e.note = t.checkout.errNote;
  return e;
}

function serverDisplay(l: ResolvedLine, value: string, lang: Lang) {
  const s = l.game.server;
  if (s?.kind === "select") return s.options.find((o) => o.value === value)?.label[lang] ?? value;
  return value.trim();
}

function buildMessage(lines: ResolvedLine[], f: Fields, acct: Record<string, Acct>, totals: { known: number; unpriced: number; total: number | null }, t: Dict, lang: Lang) {
  const m = t.checkout.msg;
  const out = [m.hello, ""];
  lines.forEach((l, i) => {
    const a = acct[l.key];
    out.push(`${i + 1}. ${l.game.name} — ${amountLabel(l.game, l.pkg, lang)}`);
    out.push(`   ${m.qty}: ${l.qty} | ${m.unit}: ${priceLabel(l.unit, lang)} | ${m.line}: ${l.lineTotal === null ? t.price.onRequest : formatDZD(l.lineTotal, lang)}`);
    out.push(`   ${l.game.accountLabel[lang]}: ${a.id.trim()}`);
    if (l.game.server) out.push(`   ${l.game.server.label[lang]}: ${serverDisplay(l, a.server, lang)}`);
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

export default function Checkout() {
  const { t, lang } = useI18n();
  usePageMeta(t.meta.checkoutTitle, t.meta.checkoutDesc, t.meta.suffix);
  const { lines, knownSubtotal, unpricedCount, total } = useCart();
  const [f, setF] = useState<Fields>({ name: "", phone: "", note: "" });
  const [acct, setAcct] = useState<Record<string, Acct>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [copy, setCopy] = useState<"idle" | "ok" | "err">("idle");

  // Invalidate a prepared message whenever the cart or language changes (inputs handled in setters).
  const sig = useMemo(() => `${lang}|` + lines.map((l) => `${l.key}:${l.qty}:${l.unit}`).join("|"), [lines, lang]);
  const firstSig = useRef(sig);
  useEffect(() => {
    if (sig === firstSig.current) return;
    firstSig.current = sig;
    setMessage(null); setCopy("idle");
    // Re-localize visible errors without wiping user input.
    setErrors((prev) => (Object.values(prev).some(Boolean) ? validate(f, lines, acct, t, lang) : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const touch = (k: string) => { if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined })); setMessage(null); setCopy("idle"); };
  const set = (k: keyof Fields) => (e: { target: { value: string } }) => { setF((p) => ({ ...p, [k]: e.target.value })); touch(k); };
  const setA = (key: string, i: number, k: keyof Acct) => (e: { target: { value: string } }) => {
    setAcct((p) => ({ ...p, [key]: { ...(p[key] ?? { id: "", server: "" }), [k]: e.target.value } }));
    touch(`${k === "id" ? "id" : "server"}-${i}`);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = validate(f, lines, acct, t, lang);
    setErrors(errs);
    const first = Object.keys(errs).find((k) => errs[k]);
    if (first) { document.getElementById(`co-${first}`)?.focus(); return; }
    const msg = buildMessage(lines, f, acct, { known: knownSubtotal, unpriced: unpricedCount, total }, t, lang);
    setMessage(msg); setCopy("idle");
    window.open(waLink(msg), "_blank", "noopener,noreferrer");
  };

  const doCopy = async () => {
    if (!message) return;
    try { await navigator.clipboard.writeText(message); setCopy("ok"); window.setTimeout(() => setCopy("idle"), 2500); } catch { setCopy("err"); }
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
                const a = acct[l.key] ?? { id: "", server: "" };
                const s = l.game.server;
                return (
                  <fieldset key={l.key} className="rounded-[1.4rem] border border-border bg-background/60 p-4" data-testid={`fieldset-account-${l.pkg.id}`}>
                    <legend className="px-2 font-bold text-[hsl(var(--wine))]"><bdi>{l.game.name}</bdi> <span className="text-xs font-semibold text-muted-foreground">{amountLabel(l.game, l.pkg, lang)} × <bdi>{l.qty}</bdi></span></legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor={`co-id-${i}`} className="text-sm font-bold">{l.game.accountLabel[lang]}</label>
                        <input {...ctl(`id-${i}`)} dir="ltr" autoComplete="off" placeholder={l.game.accountPlaceholder[lang]} value={a.id} onChange={setA(l.key, i, "id")} style={{ textAlign: lang === "ar" ? "right" : "left" }} />
                        <p className="mt-1 text-xs text-muted-foreground">{l.game.accountHint[lang]}</p>{err(`id-${i}`)}
                      </div>
                      {s && (
                        <div>
                          <label htmlFor={`co-server-${i}`} className="text-sm font-bold">{s.label[lang]}</label>
                          {s.kind === "select" ? (
                            <select {...ctl(`server-${i}`)} value={a.server} onChange={setA(l.key, i, "server")}>
                              <option value="">{t.checkout.choose(s.label[lang])}</option>
                              {s.options.map((o) => <option key={o.value} value={o.value}>{o.label[lang]}</option>)}
                            </select>
                          ) : (
                            <><input {...ctl(`server-${i}`)} autoComplete="off" placeholder={s.placeholder[lang]} value={a.server} onChange={setA(l.key, i, "server")} />
                              {s.hint && <p className="mt-1 text-xs text-muted-foreground">{s.hint[lang]}</p>}</>
                          )}
                          {err(`server-${i}`)}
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
