import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Copy, MessageCircle, RotateCcw, ShieldCheck } from "lucide-react";
import { useCart, type ResolvedLine } from "@/lib/cart";
import { formatDZD, normalizeDzPhone, priceLabel, usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { TotalsList } from "./cart";
import { img, waLink } from "@/config";

type Fields = { name: string; phone: string; note: string };
type Acct = { id: string; server: string };
type Errors = Record<string, string | undefined>;

const inputCls = "mt-1.5 h-12 w-full rounded-2xl border bg-background/60 px-4 text-sm outline-none transition focus:border-primary";
const SECRET = /password|passcode|mot de passe|otp|token/i;

function validate(f: Fields, lines: ResolvedLine[], acct: Record<string, Acct>): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = "Please enter your name.";
  if (!normalizeDzPhone(f.phone)) e.phone = "Enter a valid Algerian mobile number, e.g. 0551 23 45 67 or +213 551 23 45 67.";
  lines.forEach((l, i) => {
    const a = acct[l.key] ?? { id: "", server: "" };
    if (a.id.trim().length < 2) e[`id-${i}`] = `Please enter your ${l.game.accountLabel}.`;
    else if (SECRET.test(a.id)) e[`id-${i}`] = "Only your player ID is needed. Never share a password or code.";
    if (l.game.server && !a.server.trim()) e[`server-${i}`] = `Please ${l.game.server.kind === "select" ? "choose" : "enter"} your ${l.game.server.label}.`;
  });
  if (SECRET.test(f.note)) e.note = "Please remove any password or code. We never need them.";
  return e;
}

function buildMessage(lines: ResolvedLine[], f: Fields, acct: Record<string, Acct>, totals: { known: number; unpriced: number; total: number | null }) {
  const out = ["Hello Lauren, I would like to request this top-up order:", ""];
  lines.forEach((l, i) => {
    const a = acct[l.key];
    out.push(`${i + 1}. ${l.game.name} — ${l.pkg.name}`);
    out.push(`   Qty: ${l.qty} | Unit: ${priceLabel(l.unit)} | Line: ${l.lineTotal === null ? "Price on request" : formatDZD(l.lineTotal)}`);
    out.push(`   ${l.game.accountLabel}: ${a.id.trim()}`);
    if (l.game.server) out.push(`   ${l.game.server.label}: ${a.server.trim()}`);
    out.push("");
  });
  if (totals.unpriced > 0) {
    if (totals.known > 0) out.push(`Known subtotal: ${formatDZD(totals.known)}`);
    out.push(`Price on request: ${totals.unpriced} package(s)`, "Total: To be confirmed");
  } else if (totals.total !== null) out.push(`Total: ${formatDZD(totals.total)}`);
  out.push("", "Customer", `Name: ${f.name.trim()}`, `Phone: ${normalizeDzPhone(f.phone)}`);
  if (f.note.trim()) out.push(`Notes: ${f.note.trim()}`);
  out.push("", "Please confirm availability, account requirements and the final price before fulfillment. Thank you!");
  return out.join("\n");
}

export default function Checkout() {
  usePageMeta("Checkout", "Add your player IDs and prepare your Lauren top-up request for WhatsApp.");
  const { lines, knownSubtotal, unpricedCount, total } = useCart();
  const [f, setF] = useState<Fields>({ name: "", phone: "", note: "" });
  const [acct, setAcct] = useState<Record<string, Acct>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const sig = useMemo(() => lines.map((l) => `${l.key}:${l.qty}:${l.unit}`).join("|"), [lines]);
  const firstSig = useRef(sig);
  useEffect(() => { if (sig !== firstSig.current) { firstSig.current = sig; setMessage(null); setErrors({}); } }, [sig]);

  const clearErr = (k: string) => { if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined })); setMessage(null); };
  const set = (k: keyof Fields) => (e: { target: { value: string } }) => { setF((p) => ({ ...p, [k]: e.target.value })); clearErr(k); };
  const setA = (key: string, i: number, k: keyof Acct) => (e: { target: { value: string } }) => {
    setAcct((p) => ({ ...p, [key]: { ...(p[key] ?? { id: "", server: "" }), [k]: e.target.value } }));
    clearErr(`${k === "id" ? "id" : "server"}-${i}`);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = validate(f, lines, acct);
    setErrors(errs);
    const first = Object.keys(errs).find((k) => errs[k]);
    if (first) { document.getElementById(`co-${first}`)?.focus(); return; }
    const msg = buildMessage(lines, f, acct, { known: knownSubtotal, unpriced: unpricedCount, total });
    setMessage(msg);
    window.open(waLink(msg), "_blank", "noopener,noreferrer");
  };

  const copy = async () => {
    if (!message) return;
    try { await navigator.clipboard.writeText(message); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <p className="font-serif text-5xl italic text-primary">Nothing to check out</p>
        <p className="mt-3 text-muted-foreground">Your cart is empty. Choose a game package first.</p>
        <Link href="/games" data-testid="link-checkout-games" className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Browse games</Link>
      </div>
    );
  }

  const ctl = (k: string, extra = "") => ({
    id: `co-${k}`, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `co-${k}-err` : undefined,
    "data-testid": `input-${k}`, className: `${inputCls} ${errors[k] ? "border-destructive" : "border-input"} ${extra}`,
  });
  const err = (k: string) => errors[k] && <p id={`co-${k}-err`} role="alert" className="mt-1.5 text-xs font-medium text-destructive">{errors[k]}</p>;

  return (
    <>
      <PageHead eyebrow="Checkout" title={<>Almost <em className="text-primary">ready.</em></>}>
        Add your details and player IDs. We prepare a WhatsApp message; you press Send, then we confirm everything together.
      </PageHead>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_380px]">
        <form onSubmit={submit} noValidate className="space-y-8" aria-label="Order request">
          <section className="rounded-[2rem] border border-border bg-card/70 p-6">
            <h2 className="text-3xl">Your details</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div><label htmlFor="co-name" className="text-sm font-semibold">Name</label><input {...ctl("name")} autoComplete="name" value={f.name} onChange={set("name")} />{err("name")}</div>
              <div><label htmlFor="co-phone" className="text-sm font-semibold">Phone (Algerian mobile)</label><input {...ctl("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="05XX XX XX XX" value={f.phone} onChange={set("phone")} />{err("phone")}</div>
            </div>
          </section>

          <section className="rounded-[2rem] border border-border bg-card/70 p-6">
            <h2 className="text-3xl">Game accounts</h2>
            <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-accent" /> Player ID and server only. Never a password, verification code or login token.</p>
            <div className="mt-5 space-y-4">
              {lines.map((l, i) => {
                const a = acct[l.key] ?? { id: "", server: "" };
                const s = l.game.server;
                return (
                  <fieldset key={l.key} className="rounded-3xl border border-border bg-background/40 p-4" data-testid={`fieldset-account-${l.pkg.id}`}>
                    <legend className="px-2 font-serif text-xl">{l.game.name} <span className="font-mono text-xs text-muted-foreground">{l.pkg.name} × {l.qty}</span></legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor={`co-id-${i}`} className="text-sm font-semibold">{l.game.accountLabel}</label>
                        <input {...ctl(`id-${i}`)} autoComplete="off" placeholder={l.game.accountPlaceholder} value={a.id} onChange={setA(l.key, i, "id")} />
                        <p className="mt-1 text-xs text-muted-foreground">{l.game.accountHint}</p>{err(`id-${i}`)}
                      </div>
                      {s && (
                        <div>
                          <label htmlFor={`co-server-${i}`} className="text-sm font-semibold">{s.label}</label>
                          {s.kind === "select" ? (
                            <select {...ctl(`server-${i}`)} value={a.server} onChange={setA(l.key, i, "server")}>
                              <option value="">Choose {s.label.toLowerCase()}</option>
                              {s.options.map((o) => <option key={o} value={o}>{o}</option>)}
                            </select>
                          ) : (
                            <><input {...ctl(`server-${i}`)} autoComplete="off" placeholder={s.placeholder} value={a.server} onChange={setA(l.key, i, "server")} />
                              {s.hint && <p className="mt-1 text-xs text-muted-foreground">{s.hint}</p>}</>
                          )}
                          {err(`server-${i}`)}
                        </div>
                      )}
                    </div>
                    {l.game.note && <p className="mt-3 text-xs text-accent">{l.game.note}</p>}
                  </fieldset>
                );
              })}
            </div>
          </section>

          <div>
            <label htmlFor="co-note" className="text-sm font-semibold">Notes <span className="font-normal text-muted-foreground">(optional)</span></label>
            <textarea {...ctl("note", "h-auto py-3")} rows={3} value={f.note} onChange={set("note")} />{err("note")}
          </div>
          <p className="text-xs text-muted-foreground">Your details are only placed inside the WhatsApp message and are not saved on this site. Lauren confirms account requirements, availability and price before fulfillment. No online payment.</p>
          <button type="submit" data-testid="button-send-whatsapp" className="glow flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground transition hover:-translate-y-0.5 active:scale-[0.99]">
            <MessageCircle className="h-5 w-5" /> Prepare request on WhatsApp
          </button>

          {message && (
            <div className="rise rounded-[2rem] border border-primary/30 bg-secondary p-6" role="status" data-testid="status-whatsapp">
              <p className="font-serif text-3xl">Your message is ready</p>
              <p className="mt-1 text-sm text-muted-foreground">Nothing has been sent yet. WhatsApp should have opened with your request: review it and press <strong className="text-foreground">Send</strong>. If it didn't open, use the buttons below. Your cart stays saved.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={waLink(message)} target="_blank" rel="noopener noreferrer" data-testid="link-reopen-whatsapp" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"><RotateCcw className="h-4 w-4" /> Open WhatsApp again</a>
                <button type="button" onClick={copy} data-testid="button-copy-order" className="inline-flex items-center gap-2 rounded-full border border-primary/40 px-5 py-2.5 text-sm font-semibold text-primary"><Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy message"}</button>
              </div>
              <pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-background/70 p-4 font-mono text-xs" data-testid="text-order-message">{message}</pre>
            </div>
          )}
        </form>

        <aside className="h-fit rounded-[2rem] border border-border bg-card p-7 lg:sticky lg:top-28">
          <div className="flex items-baseline justify-between"><h2 className="text-3xl">Order summary</h2><Link href="/cart" className="text-sm font-semibold text-primary" data-testid="link-edit-cart">Edit</Link></div>
          <ul className="mt-5 space-y-4">
            {lines.map((l) => (
              <li key={l.key} className="flex items-center gap-3">
                <img src={img(l.game.image)} alt="" className="h-14 w-12 rounded-xl object-cover" />
                <div className="flex-1 text-sm"><p className="font-medium leading-tight">{l.game.name}</p><p className="font-mono text-xs text-muted-foreground">{l.pkg.name} · {l.qty} × {priceLabel(l.unit)}</p></div>
                <p className="text-right text-xs font-semibold">{l.lineTotal === null ? "On request" : formatDZD(l.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-6 border-t border-border pt-4"><TotalsList testPrefix="text-checkout" /></div>
        </aside>
      </div>
    </>
  );
}
