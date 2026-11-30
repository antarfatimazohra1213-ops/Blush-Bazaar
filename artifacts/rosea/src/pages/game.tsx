import { useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Info, ShieldCheck, ShoppingBag } from "lucide-react";
import { getGame, isPriced, type Game, type Package } from "@/data/catalog";
import { img } from "@/config";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";
import { amountLabel, priceLabel, usePageMeta } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { QtyStepper } from "@/components/shop/qty-stepper";
import { Sparkle } from "@/components/shop/logo";
import NotFound from "./not-found";

function PackageCard({ game, pkg }: { game: Game; pkg: Package }) {
  const { t, lang } = useI18n();
  const { add } = useCart();
  const { toast } = useToast();
  const [qty, setQty] = useState(1);
  const name = amountLabel(game, pkg, lang);
  return (
    <div className="soft-card flex flex-col rounded-[1.5rem] p-2" data-testid={`card-package-${pkg.id}`}>
      <div className="relative aspect-[5/3] overflow-hidden rounded-[1.1rem]">
        <img src={img(game.image)} alt="" loading="lazy" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_30%,hsl(343_50%_20%/.65))]" />
        <Sparkle className="absolute end-2 top-2 h-4 w-4 text-[hsl(30_60%_98%)]" />
        {pkg.amount !== null && <p className="absolute bottom-2 start-3 text-xl font-extrabold text-[hsl(30_60%_98%)] md:text-2xl"><bdi dir="ltr">{pkg.amount.toLocaleString("en-US")}</bdi></p>}
      </div>
      <div className="flex flex-1 flex-col gap-2 px-1.5 pb-1.5 pt-2.5">
        <p className="text-sm font-bold text-[hsl(var(--wine))]">{name}</p>
        <p className={`text-xs font-semibold ${isPriced(pkg) ? "text-foreground" : "text-[hsl(var(--rose))]"}`} data-testid={`text-price-${pkg.id}`}><bdi>{priceLabel(pkg.priceDzd, lang)}</bdi></p>
        <div className="mt-auto flex flex-col gap-2">
          <QtyStepper size="sm" value={qty} onChange={(n) => setQty(Math.min(10, Math.max(1, n)))} label={t.game.qtyFor(name)} id={pkg.id} />
          <button type="button" data-testid={`button-add-${pkg.id}`}
            onClick={() => { add(game.slug, pkg.id, qty); toast({ title: t.game.added, description: t.game.addedDesc(`${game.name} · ${name}`, qty) }); setQty(1); }}
            className="btn-rose inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-bold transition active:scale-[0.98] sm:text-sm">
            <ShoppingBag className="h-4 w-4" />{t.game.add}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function GamePage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const game = getGame(slug);
  const { t, l } = useI18n();
  usePageMeta(game ? `${game.name} — ${l(game.currency)}` : t.meta.notFoundTitle, game ? t.meta.gameDesc(game.name, l(game.currency)) : t.notFound.body, t.meta.suffix);
  if (!game) return <NotFound />;
  return (
    <>
      <section className="hero-wash">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-6">
          <Link href="/games" data-testid="link-back-games" className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 text-sm font-semibold text-[hsl(var(--wine))]">
            <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />{t.game.back}
          </Link>
          <div className="mt-6 grid items-center gap-6 md:grid-cols-[280px_1fr] md:gap-10">
            <img src={img(game.image)} alt="" className="mx-auto aspect-[4/5] w-48 -rotate-2 rounded-[1.6rem] border-[6px] border-[hsl(30_60%_99%)] object-cover shadow-[0_24px_50px_-24px_hsl(343_50%_30%/.55)] md:w-full" />
            <div>
              <p className="inline-flex rounded-full bg-card px-3 py-1 text-xs font-bold text-[hsl(var(--wine))]">{t.categories[game.category]} · {l(game.currency)}</p>
              <h1 className="mt-3 text-4xl leading-tight md:text-6xl" data-testid="text-game-name"><bdi>{game.name}</bdi></h1>
              <p className="mt-3 max-w-xl text-foreground/75">{l(game.description)}</p>
              <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-[hsl(var(--wine))]">
                <span className="rounded-full bg-card/80 px-3 py-1.5">{t.game.need(l(game.accountLabel))}</span>
                {game.server && <span className="rounded-full bg-card/80 px-3 py-1.5">{t.game.needServer(l(game.server.label))}</span>}
                <span className="inline-flex items-center gap-1 rounded-full bg-card/80 px-3 py-1.5"><ShieldCheck className="h-3.5 w-3.5" />{t.game.never}</span>
              </div>
              {game.note && <p className="mt-4 max-w-xl rounded-2xl bg-card/80 p-3 text-xs text-[hsl(var(--wine))]">{l(game.note)}</p>}
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pt-10">
        <h2 className="text-3xl">{t.game.packages}</h2>
        <p className="mt-2 flex max-w-2xl items-start gap-2 rounded-2xl bg-secondary/70 p-3 text-xs text-[hsl(var(--wine))]" data-testid="text-illustrative-note">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />{game.packageNote ? l(game.packageNote) : t.game.illustrative}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {game.packages.map((p) => <PackageCard key={p.id} game={game} pkg={p} />)}
        </div>
      </section>
    </>
  );
}
