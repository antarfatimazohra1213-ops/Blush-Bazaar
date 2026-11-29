import { useState } from "react";
import { Link, useParams, useSearch } from "wouter";
import { ArrowLeft, Check, Info, ShoppingBag } from "lucide-react";
import { getGame, isPriced } from "@/data/catalog";
import { useCart } from "@/lib/cart";
import { formatDZD, priceLabel, usePageMeta } from "@/lib/format";
import { QtyStepper } from "@/components/shop/qty-stepper";
import { useToast } from "@/hooks/use-toast";
import { img } from "@/config";
import NotFound from "./not-found";

export default function GamePage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const game = getGame(slug);
  usePageMeta(game ? `${game.name} — ${game.currency}` : "Game not found", game ? `Request ${game.currency} for ${game.name} with Lauren. ${game.tagline}` : "This game is not in the Lauren catalog.", game?.image);
  const search = useSearch();
  const initial = new URLSearchParams(search).get("pkg");
  const [pkgId, setPkgId] = useState<string>(() => (game?.packages.some((p) => p.id === initial) ? initial! : game?.packages[0]?.id ?? ""));
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const { add } = useCart();
  const { toast } = useToast();

  if (!game) return <NotFound />;
  const pkg = game.packages.find((p) => p.id === pkgId);

  const onAdd = () => {
    if (!pkg) return;
    add(game.slug, pkg.id, qty);
    setAdded(true); window.setTimeout(() => setAdded(false), 1800);
    toast({ title: "Added to cart", description: `${game.name}: ${pkg.name} × ${qty}` });
  };

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <Link href="/games" data-testid="link-back-games" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> All games</Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rise relative overflow-hidden rounded-[2rem] border border-border lg:sticky lg:top-24 lg:h-fit">
          <img src={img(game.image)} alt={`${game.name} themed illustration`} className="aspect-[4/5] w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-transparent" />
          <p className="absolute bottom-4 left-5 right-5 text-[11px] text-foreground/60">Original illustration inspired by {game.name}. Not official artwork.</p>
        </div>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-accent">{game.category} · {game.currency}</p>
          <h1 className="mt-2 text-5xl leading-[0.95] md:text-7xl" data-testid="text-game-name">{game.name}</h1>
          <p className="mt-4 text-muted-foreground">{game.description}</p>

          <fieldset className="mt-8">
            <legend className="text-sm font-semibold">Choose a package</legend>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {game.packages.map((p) => {
                const on = p.id === pkgId;
                return (
                  <label key={p.id} data-testid={`option-package-${p.id}`}
                    className={`relative cursor-pointer rounded-2xl border p-4 transition ${on ? "glow border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40"}`}>
                    <input type="radio" name="package" value={p.id} checked={on} onChange={() => setPkgId(p.id)} className="sr-only" />
                    {on && <Check className="absolute right-3 top-3 h-4 w-4 text-primary" />}
                    <span className="block font-mono text-xl">{p.amount.toLocaleString("en-US")}</span>
                    <span className="block text-xs text-muted-foreground">{game.currency}</span>
                    <span className={`mt-3 block text-sm ${isPriced(p) ? "font-semibold" : "text-accent"}`}>{priceLabel(p.priceDzd)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-6 flex flex-wrap items-center gap-4 rounded-3xl border border-border bg-card/70 p-4">
            <QtyStepper value={qty} onChange={setQty} label="Quantity" id="game" />
            <div className="mr-auto text-sm">
              <p className="text-muted-foreground">Line price</p>
              <p className="font-semibold" data-testid="text-line-price">{pkg && isPriced(pkg) ? formatDZD(pkg.priceDzd * qty) : "Price on request"}</p>
            </div>
            <button type="button" onClick={onAdd} disabled={!pkg} data-testid="button-add-to-cart"
              className="glow inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground transition hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-50">
              {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />} {added ? "Added" : "Add to cart"}
            </button>
          </div>
          <Link href="/cart" data-testid="link-view-cart" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">View cart</Link>

          <div className="mt-8 space-y-3 text-sm">
            <p className="flex gap-3 rounded-2xl bg-secondary p-4"><Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>At checkout you'll add your {game.accountLabel}{game.server ? ` and ${game.server.label}` : ""}. Package listings are illustrative; availability, price and the method for your account are confirmed on WhatsApp before fulfillment. We never ask for passwords or login codes.</span></p>
            {game.note && <p className="rounded-2xl border border-accent/30 p-4 text-accent" data-testid="text-game-note">{game.note}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
