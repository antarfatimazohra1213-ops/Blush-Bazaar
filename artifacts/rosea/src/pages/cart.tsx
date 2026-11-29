import { Link } from "wouter";
import { ArrowRight, Trash2 } from "lucide-react";
import { useCart } from "@/lib/cart";
import { formatDZD, priceLabel, usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { QtyStepper } from "@/components/shop/qty-stepper";
import { img } from "@/config";

export function TotalsList({ testPrefix }: { testPrefix: string }) {
  const { count, knownSubtotal, unpricedCount, total, lines } = useCart();
  const priced = lines.length - unpricedCount;
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between"><dt className="text-muted-foreground">Items</dt><dd>{count}</dd></div>
      {unpricedCount > 0 && priced > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Known subtotal</dt><dd data-testid={`${testPrefix}-known-subtotal`}>{formatDZD(knownSubtotal)}</dd></div>}
      {unpricedCount > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Price on request</dt><dd>{unpricedCount} {unpricedCount === 1 ? "package" : "packages"}</dd></div>}
      <div className="flex justify-between border-t border-border pt-3 text-base font-semibold"><dt>Total</dt><dd data-testid={`${testPrefix}-total`} className={total === null ? "text-accent" : ""}>{total === null ? "To be confirmed" : formatDZD(total)}</dd></div>
    </dl>
  );
}

export default function Cart() {
  usePageMeta("Cart", "Review the top-up packages in your Lauren cart.");
  const { lines, setQty, remove, clear } = useCart();
  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-md px-5 py-24 text-center">
        <p className="font-serif text-5xl italic text-primary">Your cart is empty</p>
        <p className="mt-3 text-muted-foreground">Choose a game and a package to start a request.</p>
        <Link href="/games" data-testid="link-empty-games" className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Browse games</Link>
      </div>
    );
  }
  return (
    <>
      <PageHead eyebrow="Cart" title={<>Your <em className="text-primary">selection.</em></>} />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_360px]">
        <div>
          <ul className="space-y-3">
            {lines.map((l) => (
              <li key={l.key} data-testid={`row-cart-${l.pkg.id}`} className="flex flex-wrap items-center gap-4 rounded-3xl border border-border bg-card p-3 pr-4">
                <Link href={`/game/${l.game.slug}`}><img src={img(l.game.image)} alt="" className="h-20 w-16 rounded-2xl object-cover" /></Link>
                <div className="min-w-[10rem] flex-1">
                  <Link href={`/game/${l.game.slug}`} className="font-serif text-2xl leading-none hover:text-primary">{l.game.name}</Link>
                  <p className="mt-1 font-mono text-sm text-muted-foreground">{l.pkg.name}</p>
                  <p className="text-xs text-muted-foreground">Unit: {priceLabel(l.unit)}</p>
                </div>
                <QtyStepper value={l.qty} onChange={(n) => setQty(l.key, n)} label={`Quantity for ${l.game.name} ${l.pkg.name}`} id={l.pkg.id} />
                <p className="w-32 text-right text-sm font-semibold" data-testid={`text-line-total-${l.pkg.id}`}>{l.lineTotal === null ? "Price on request" : formatDZD(l.lineTotal)}</p>
                <button type="button" onClick={() => remove(l.key)} aria-label={`Remove ${l.game.name} ${l.pkg.name}`} data-testid={`button-remove-${l.pkg.id}`}
                  className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={clear} data-testid="button-clear-cart" className="mt-4 text-sm text-muted-foreground hover:text-destructive">Clear cart</button>
        </div>
        <aside className="h-fit rounded-[2rem] border border-border bg-card p-7 lg:sticky lg:top-28">
          <h2 className="text-3xl">Summary</h2>
          <div className="mt-5"><TotalsList testPrefix="text-cart" /></div>
          <p className="mt-4 rounded-xl bg-secondary p-3 text-xs text-muted-foreground">Prices and availability are confirmed on WhatsApp before fulfillment. No payment is taken on this site.</p>
          <Link href="/checkout" data-testid="link-checkout" className="glow mt-5 flex h-14 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground">Continue to checkout <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/games" className="mt-3 block text-center text-sm text-muted-foreground hover:text-primary">Keep browsing</Link>
        </aside>
      </div>
    </>
  );
}
