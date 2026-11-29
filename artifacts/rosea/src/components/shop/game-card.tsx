import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { lowestPrice, type Game } from "@/data/catalog";
import { formatDZD } from "@/lib/format";
import { img } from "@/config";

export function GameCard({ game, index = 0 }: { game: Game; index?: number }) {
  const low = lowestPrice(game);
  return (
    <Link href={`/game/${game.slug}`} data-testid={`card-game-${game.slug}`}
      className="rise group relative block overflow-hidden rounded-[1.75rem] border border-border bg-card transition duration-500 hover:-translate-y-1 hover:border-primary/40 hover:shadow-[0_30px_60px_-30px_hsl(332_92%_60%/.55)]"
      style={{ animationDelay: `${index * 60}ms` }}>
      <div className="relative aspect-[4/5] overflow-hidden">
        <img src={img(game.image)} alt={`${game.name} themed illustration`} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.06]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(290_32%_5%)] via-[hsl(290_32%_5%/.35)] to-transparent" />
        <span className="absolute left-4 top-4 rounded-full border border-white/15 bg-black/30 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/85 backdrop-blur">{game.category}</span>
        <span className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 transition duration-300 group-hover:opacity-100"><ArrowUpRight className="h-4 w-4" /></span>
        <div className="absolute inset-x-0 bottom-0 p-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-primary">{game.currency}</p>
          <h3 className="mt-1 text-[1.9rem] leading-none">{game.name}</h3>
          <p className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>{game.packages.length} packages</span>
            <span data-testid={`text-from-${game.slug}`}>{low === null ? "Price on request" : `From ${formatDZD(low)}`}</span>
          </p>
        </div>
      </div>
    </Link>
  );
}
