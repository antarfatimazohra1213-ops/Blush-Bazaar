import { Link } from "wouter";
import { ArrowRight, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";
import { amountLabel, formatDZD, priceLabel, usePageMeta } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { PageHead } from "@/components/shop/page-head";
import { QtyStepper } from "@/components/shop/qty-stepper";
import { TotalsList } from "@/components/shop/totals";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { img } from "@/config";

export function EmptyState({ title, body, cta, testId }: { title: string; body: string; cta: string; testId: string }) {
  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center" data-testid={testId}>
      <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-secondary text-[hsl(var(--wine))]"><ShoppingBag className="h-8 w-8" /></span>
      <h1 className="mt-5 text-4xl">{title}</h1>
      <p className="mt-3 text-muted-foreground">{body}</p>
      <Link href="/games" data-testid={`link-${testId}-games`} className="btn-rose mt-8 inline-block rounded-full px-6 py-3 font-bold">{cta}</Link>
    </div>
  );
}

export default function Cart() {
  const { t, lang } = useI18n();
  usePageMeta(t.meta.cartTitle, t.meta.cartDesc, t.meta.suffix);
  const { lines, setQty, remove, clear } = useCart();
  const { toast } = useToast();
  if (lines.length === 0) return <EmptyState title={t.cart.empty} body={t.cart.emptyBody} cta={t.cart.browse} testId="empty-cart" />;
  return (
    <>
      <PageHead eyebrow={t.cart.eyebrow} title={t.cart.title} />
      <div className="mx-auto grid max-w-6xl gap-8 px-5 pt-8 lg:grid-cols-[1fr_360px]">
        <div>
          <ul className="space-y-3">
            {lines.map((l) => {
              const name = amountLabel(l.game, l.pkg, lang);
              const full = `${l.game.name} ${name}`;
              return (
                <li key={l.key} data-testid={`row-cart-${l.pkg.id}`} className="soft-card flex flex-wrap items-center gap-3 rounded-[1.6rem] p-3">
                  <Link href={`/game/${l.game.slug}`} className="shrink-0"><img src={img(l.game.image)} alt="" className="h-20 w-16 rounded-2xl object-cover" /></Link>
                  <div className="min-w-0 flex-1 basis-40">
                    <Link href={`/game/${l.game.slug}`} className="font-bold text-[hsl(var(--wine))] hover:underline"><bdi>{l.game.name}</bdi></Link>
                    <p className="text-sm">{name}</p>
                    <p className="text-xs text-muted-foreground">{t.cart.unit}: <bdi>{priceLabel(l.unit, lang)}</bdi></p>
                  </div>
                  <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
                    <QtyStepper value={l.qty} onChange={(n) => setQty(l.key, n)} label={t.game.qtyFor(full)} id={l.pkg.id} />
                    <p className="min-w-24 text-end text-sm font-bold" data-testid={`text-line-total-${l.pkg.id}`}><bdi>{l.lineTotal === null ? t.price.onRequest : formatDZD(l.lineTotal, lang)}</bdi></p>
                    <button type="button" onClick={() => { remove(l.key); toast({ title: t.cart.removed, description: full }); }} aria-label={t.cart.remove(full)} data-testid={`button-remove-${l.pkg.id}`}
                      className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Link href="/games" className="btn-outline rounded-full px-5 py-2.5 text-sm font-bold" data-testid="link-continue-shopping">{t.cart.continue}</Link>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button type="button" data-testid="button-clear-cart" className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-destructive hover:underline">{t.cart.clear}</button>
              </AlertDialogTrigger>
              <AlertDialogContent className="rounded-[1.6rem]">
                <AlertDialogHeader><AlertDialogTitle>{t.cart.clearTitle}</AlertDialogTitle><AlertDialogDescription>{t.cart.clearBody}</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter className="gap-2">
                  <AlertDialogCancel className="rounded-full" data-testid="button-cancel-clear">{t.cart.cancel}</AlertDialogCancel>
                  <AlertDialogAction className="rounded-full bg-[hsl(var(--wine))] text-[hsl(30_50%_97%)]" data-testid="button-confirm-clear" onClick={() => { clear(); toast({ title: t.cart.cleared }); }}>{t.cart.confirmClear}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
        <aside className="soft-card h-fit rounded-[1.8rem] p-6 lg:sticky lg:top-24">
          <h2 className="text-2xl">{t.cart.summary}</h2>
          <div className="mt-5"><TotalsList testPrefix="text-cart" /></div>
          <p className="mt-4 rounded-xl bg-secondary p-3 text-xs text-[hsl(var(--wine))]">{t.cart.note}</p>
          <Link href="/checkout" data-testid="link-checkout" className="btn-rose mt-5 flex h-12 items-center justify-center gap-2 rounded-full font-bold">{t.cart.checkout}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" /></Link>
        </aside>
      </div>
    </>
  );
}
