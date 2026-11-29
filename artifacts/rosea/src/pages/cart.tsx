import { Link } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Trash2 } from "lucide-react";
import { useCart } from "@/lib/cart";
import { formatDZD, usePageMeta } from "@/lib/format";
import { QtyStepper } from "@/components/shop/qty-stepper";
import { PageHead } from "@/components/shop/page-head";
import { STORE, img } from "@/config";

export default function Cart() {
  usePageMeta("Your cart", "Review the pieces in your Roséa cart before ordering on WhatsApp.");
  const { lines, subtotal, count, setQty, remove } = useCart();

  if (lines.length === 0) {
    return (
      <>
        <PageHead eyebrow="Your cart" title={<>Your cart is <em className="text-primary">empty</em></>} />
        <div className="mx-auto max-w-md px-5 pt-6 text-center">
          <div className="mx-auto grid h-40 w-40 place-items-center rounded-full bg-secondary">
            <svg viewBox="0 0 80 80" className="h-20 w-20 text-primary" aria-hidden="true"><rect x="14" y="30" width="52" height="38" rx="6" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M40 30v38M14 44h52M40 30c-6-12-20-10-16-2 3 5 16 2 16 2Zm0 0c6-12 20-10 16-2-3 5-16 2-16 2Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /></svg>
          </div>
          <p className="mt-6 text-muted-foreground">A gift waiting to be filled. Find something lovely and it will appear here, saved on this device.</p>
          <Link href="/shop" data-testid="link-empty-shop" className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 font-semibold text-primary-foreground">Start shopping <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead eyebrow="Your cart" title={<>{count} lovely {count === 1 ? "thing" : "things"}</>} />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pt-4 lg:grid-cols-[1fr_360px]">
        <ul className="divide-y divide-border">
          <AnimatePresence initial={false}>
            {lines.map(({ product, qty, lineTotal }) => (
              <motion.li key={product.slug} layout exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.3 }} className="flex gap-4 py-5" data-testid={`row-cart-${product.slug}`}>
                <Link href={`/product/${product.slug}`} className="shrink-0 overflow-hidden rounded-2xl bg-secondary">
                  <img src={img(product.image)} alt={product.name} className="h-28 w-24 object-cover sm:h-32 sm:w-28" />
                </Link>
                <div className="flex flex-1 flex-col">
                  <div className="flex justify-between gap-3">
                    <div>
                      <Link href={`/product/${product.slug}`} className="font-serif text-lg leading-tight hover:text-primary">{product.name}</Link>
                      <p className="text-sm text-muted-foreground">{formatDZD(product.price)} each</p>
                    </div>
                    <p className="font-semibold" data-testid={`text-line-total-${product.slug}`}>{formatDZD(lineTotal)}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <QtyStepper value={qty} onChange={(n) => setQty(product.slug, n)} label={`Quantity of ${product.name}`} id={product.slug} />
                    <button type="button" onClick={() => remove(product.slug)} aria-label={`Remove ${product.name}`} data-testid={`button-remove-${product.slug}`}
                      className="grid h-11 w-11 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <aside className="h-fit rounded-[2rem] bg-card p-7 shadow-[0_30px_60px_-40px_hsl(338_62%_30%/.5)] lg:sticky lg:top-28">
          <h2 className="text-2xl">Summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between"><dt>Items</dt><dd>{count}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>Merchandise subtotal</dt><dd data-testid="text-subtotal">{formatDZD(subtotal)}</dd></div>
            <div className="flex justify-between text-muted-foreground"><dt>Delivery</dt><dd>Confirmed on WhatsApp</dd></div>
          </dl>
          <p className="mt-4 rounded-xl bg-secondary p-3 text-xs text-secondary-foreground">{STORE.deliveryNote}. The subtotal above does not include delivery.</p>
          <Link href="/checkout" data-testid="link-checkout" className="mt-6 flex h-12 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground transition hover:-translate-y-0.5">
            Continue to checkout <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/shop" className="mt-3 block text-center text-sm font-semibold text-primary">Keep shopping</Link>
        </aside>
      </div>
    </>
  );
}
