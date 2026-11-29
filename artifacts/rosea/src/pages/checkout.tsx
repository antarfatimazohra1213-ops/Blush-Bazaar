import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { Copy, MessageCircle, RotateCcw } from "lucide-react";
import { useCart, type ResolvedLine } from "@/lib/cart";
import { formatDZD, normalizeDzPhone, usePageMeta } from "@/lib/format";
import { wilayas } from "@/data/wilayas";
import { PageHead } from "@/components/shop/page-head";
import { STORE, img, waLink } from "@/config";

type Fields = { name: string; phone: string; wilaya: string; city: string; address: string; note: string };
type Errors = Partial<Record<keyof Fields, string>>;

function validate(f: Fields): Errors {
  const e: Errors = {};
  if (f.name.trim().length < 2) e.name = "Please enter your full name.";
  if (!normalizeDzPhone(f.phone)) e.phone = "Enter a valid Algerian mobile number, e.g. 0551 23 45 67 or +213 551 23 45 67.";
  if (!wilayas.some((w) => w.name === f.wilaya)) e.wilaya = "Please choose your wilaya.";
  if (f.city.trim().length < 2) e.city = "Please enter your city or commune.";
  if (f.address.trim().length < 6) e.address = "Please enter your full street address.";
  return e;
}

function buildMessage(lines: ResolvedLine[], subtotal: number, f: Fields) {
  const w = wilayas.find((x) => x.name === f.wilaya);
  const out = [
    "Hello Roséa, I would like to place this order:",
    "",
    ...lines.map((l, i) => `${i + 1}. ${l.product.name}\n   Qty: ${l.qty} x ${formatDZD(l.product.price)} = ${formatDZD(l.lineTotal)}`),
    "",
    `Merchandise subtotal: ${formatDZD(subtotal)}`,
    `${STORE.deliveryNote}.`,
    "",
    "Customer details",
    `Name: ${f.name.trim()}`,
    `Phone: ${normalizeDzPhone(f.phone)}`,
    `Wilaya: ${w ? `${w.code} - ${w.name}` : f.wilaya}`,
    `City: ${f.city.trim()}`,
    `Address: ${f.address.trim()}`,
  ];
  if (f.note.trim()) out.push(`Note: ${f.note.trim()}`);
  out.push("", "Please confirm availability and the delivery fee. Thank you!");
  return out.join("\n");
}

const inputCls = "mt-1.5 h-12 w-full rounded-2xl border bg-card px-4 text-sm outline-none transition focus:border-primary";

export default function Checkout() {
  usePageMeta("Checkout", "Enter your details and send your Roséa order on WhatsApp.");
  const { lines, subtotal, count } = useCart();
  const [f, setF] = useState<Fields>({ name: "", phone: "", wilaya: "", city: "", address: "", note: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    setF((p) => ({ ...p, [k]: e.target.value }));
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }));
    setMessage(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = validate(f);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) { document.getElementById(`co-${first}`)?.focus(); return; }
    const msg = buildMessage(lines, subtotal, f);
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
        <p className="font-serif text-4xl italic text-primary">Nothing to check out</p>
        <p className="mt-3 text-muted-foreground">Your cart is empty. Add a few pieces first.</p>
        <Link href="/shop" className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Go to the shop</Link>
      </div>
    );
  }

  const field = (k: keyof Fields, label: string, node: ReactNode) => (
    <div>
      <label htmlFor={`co-${k}`} className="text-sm font-semibold">{label}</label>
      {node}
      {errors[k] && <p id={`co-${k}-err`} role="alert" className="mt-1.5 text-xs font-medium text-destructive">{errors[k]}</p>}
    </div>
  );
  const aria = (k: keyof Fields) => ({ id: `co-${k}`, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `co-${k}-err` : undefined, "data-testid": `input-${k}`, className: `${inputCls} ${errors[k] ? "border-destructive" : "border-input"}` });

  return (
    <>
      <PageHead eyebrow="Checkout" title={<>Almost <em className="text-primary">wrapped</em></>}>
        Fill in your details and we will prepare your order as a WhatsApp message. You press Send, then we confirm everything together.
      </PageHead>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-4 lg:grid-cols-[1fr_380px]">
        <form onSubmit={submit} noValidate className="space-y-5" aria-label="Delivery details">
          <div className="grid gap-5 sm:grid-cols-2">
            {field("name", "Full name", <input {...aria("name")} autoComplete="name" value={f.name} onChange={set("name")} />)}
            {field("phone", "Phone (Algerian mobile)", <input {...aria("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="05XX XX XX XX" value={f.phone} onChange={set("phone")} />)}
            {field("wilaya", "Wilaya", (
              <select {...aria("wilaya")} value={f.wilaya} onChange={set("wilaya")}>
                <option value="">Choose your wilaya</option>
                {wilayas.map((w) => <option key={w.code} value={w.name}>{w.code} - {w.name}</option>)}
              </select>
            ))}
            {field("city", "City / commune", <input {...aria("city")} autoComplete="address-level2" value={f.city} onChange={set("city")} />)}
          </div>
          {field("address", "Full address", <textarea {...aria("address")} rows={3} autoComplete="street-address" placeholder="Street, building, floor, landmark" value={f.address} onChange={set("address")} className={`${aria("address").className} h-auto py-3`} />)}
          <div>
            <label htmlFor="co-note" className="text-sm font-semibold">Note <span className="font-normal text-muted-foreground">(optional: phone model, initial, gift wrap)</span></label>
            <textarea id="co-note" rows={2} value={f.note} onChange={set("note")} data-testid="input-note" className={`${inputCls} h-auto border-input py-3`} />
          </div>
          <p className="text-xs text-muted-foreground">Your details are only placed inside the WhatsApp message. They are not saved on this site.</p>
          <button type="submit" data-testid="button-send-whatsapp" className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground shadow-[0_14px_30px_-12px_hsl(338_62%_44%/.7)] transition hover:-translate-y-0.5 active:scale-[0.99]">
            <MessageCircle className="h-5 w-5" /> Prepare order on WhatsApp
          </button>

          {message && (
            <div className="rise rounded-[2rem] border border-primary/25 bg-secondary p-6" role="status" data-testid="status-whatsapp">
              <p className="font-serif text-2xl">WhatsApp should now be open</p>
              <p className="mt-1 text-sm text-muted-foreground">Your order is not sent yet. Review the message in WhatsApp and press <strong>Send</strong>. We will reply to confirm availability and the delivery fee. Your cart stays saved until you are done.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={waLink(message)} target="_blank" rel="noopener noreferrer" data-testid="link-reopen-whatsapp" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"><RotateCcw className="h-4 w-4" /> Reopen WhatsApp</a>
                <button type="button" onClick={copy} data-testid="button-copy-order" className="inline-flex items-center gap-2 rounded-full border border-primary/30 px-5 py-2.5 text-sm font-semibold text-primary"><Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy order text"}</button>
              </div>
              <pre className="mt-4 max-h-60 overflow-auto whitespace-pre-wrap rounded-2xl bg-card p-4 font-sans text-xs">{message}</pre>
            </div>
          )}
        </form>

        <aside className="h-fit rounded-[2rem] bg-card p-7 shadow-[0_30px_60px_-40px_hsl(338_62%_30%/.5)] lg:sticky lg:top-28">
          <div className="flex items-baseline justify-between"><h2 className="text-2xl">Order summary</h2><Link href="/cart" className="text-sm font-semibold text-primary">Edit</Link></div>
          <ul className="mt-5 space-y-4">
            {lines.map((l) => (
              <li key={l.product.slug} className="flex items-center gap-3">
                <img src={img(l.product.image)} alt="" className="h-14 w-12 rounded-xl object-cover" />
                <div className="flex-1 text-sm"><p className="font-medium leading-tight">{l.product.name}</p><p className="text-muted-foreground">{l.qty} × {formatDZD(l.product.price)}</p></div>
                <p className="text-sm font-semibold">{formatDZD(l.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex justify-between"><dt>Items</dt><dd>{count}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>Merchandise subtotal</dt><dd data-testid="text-checkout-subtotal">{formatDZD(subtotal)}</dd></div>
            <div className="flex justify-between text-muted-foreground"><dt>Delivery</dt><dd>Confirmed on WhatsApp</dd></div>
          </dl>
          <p className="mt-4 rounded-xl bg-secondary p-3 text-xs">{STORE.deliveryNote}. No payment is taken on this site.</p>
        </aside>
      </div>
    </>
  );
}
