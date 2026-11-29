import { useCart } from "@/lib/cart";
import { formatDZD } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function TotalsList({ testPrefix }: { testPrefix: string }) {
  const { count, knownSubtotal, unpricedCount, total, lines } = useCart();
  const { t, lang } = useI18n();
  const priced = lines.length - unpricedCount;
  return (
    <dl className="space-y-2.5 text-sm">
      <div className="flex justify-between"><dt className="text-muted-foreground">{t.cart.items}</dt><dd><bdi>{count}</bdi></dd></div>
      {unpricedCount > 0 && priced > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t.cart.knownSubtotal}</dt><dd data-testid={`${testPrefix}-known-subtotal`}><bdi>{formatDZD(knownSubtotal, lang)}</bdi></dd></div>}
      {unpricedCount > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t.cart.unpriced}</dt><dd>{t.cart.unpricedN(unpricedCount)}</dd></div>}
      <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-[hsl(var(--wine))]"><dt>{t.cart.total}</dt>
        <dd data-testid={`${testPrefix}-total`}>{total === null ? t.cart.tbc : <bdi>{formatDZD(total, lang)}</bdi>}</dd></div>
    </dl>
  );
}
