import { useState } from "react";
import { Link } from "wouter";
import { Sparkles } from "lucide-react";
import { GAMES, OFFERS, getGame, getPackage } from "@/data/catalog";
import { PageHead } from "@/components/shop/page-head";
import { priceLabel, usePageMeta } from "@/lib/format";
import { img } from "@/config";

export default function Offers() {
  usePageMeta("Offers", "Current Lauren offers, when there are any, plus a quick browse of every package listing.");
  const [game, setGame] = useState(GAMES[0].slug);
  const active = OFFERS.flatMap((o) => {
    const g = getGame(o.gameSlug); const p = g && getPackage(g, o.packageId);
    return g && p ? [{ o, g, p }] : [];
  });
  const sel = getGame(game) ?? GAMES[0];
  return (
    <>
      <PageHead eyebrow="Offers" title={<>Honest <em className="text-primary">offers only.</em></>}>
        We list offers here only when they are real and current. No invented discounts.
      </PageHead>
      <div className="mx-auto max-w-6xl px-5">
        {active.length === 0 ? (
          <div className="rounded-[2rem] border border-border bg-card/60 p-8 md:p-10" data-testid="status-no-offers">
            <Sparkles className="h-6 w-6 text-accent" />
            <h2 className="mt-3 text-4xl">No active offers right now.</h2>
            <p className="mt-2 max-w-lg text-muted-foreground">Check back later, or message us on WhatsApp. Meanwhile, browse package listings below.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {active.map(({ o, g, p }) => (
              <Link key={`${g.slug}-${p.id}`} href={`/game/${g.slug}?pkg=${p.id}`} data-testid={`card-offer-${p.id}`} className="flex gap-4 rounded-3xl border border-primary/30 bg-card p-4 transition hover:-translate-y-0.5">
                <img src={img(g.image)} alt="" className="h-24 w-20 rounded-2xl object-cover" />
                <div><p className="font-mono text-[10px] uppercase tracking-widest text-primary">{o.title}</p><p className="mt-1 text-xl font-serif">{g.name}: {p.name}</p><p className="text-sm text-muted-foreground">{o.detail}</p></div>
              </Link>
            ))}
          </div>
        )}
        <h2 className="mt-16 text-4xl">Browse packages</h2>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Choose game">
          {GAMES.map((g) => (
            <button key={g.slug} type="button" role="tab" aria-selected={game === g.slug} onClick={() => setGame(g.slug)} data-testid={`tab-offers-${g.slug}`}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm transition ${game === g.slug ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground/75 hover:border-primary/50"}`}>{g.name}</button>
          ))}
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" role="tabpanel">
          {sel.packages.map((p) => (
            <li key={p.id}>
              <Link href={`/game/${sel.slug}?pkg=${p.id}`} data-testid={`link-package-${p.id}`} className="block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/50">
                <p className="font-mono text-lg">{p.amount.toLocaleString("en-US")}</p>
                <p className="text-xs text-muted-foreground">{sel.currency}</p>
                <p className="mt-3 text-sm text-primary">{priceLabel(p.priceDzd)}</p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
