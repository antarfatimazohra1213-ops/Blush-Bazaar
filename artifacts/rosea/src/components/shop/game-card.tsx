import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import type { Game } from "@/data/catalog";
import { img } from "@/config";
import { useI18n } from "@/lib/i18n";

export function GameCard({ game, badge }: { game: Game; badge?: string }) {
  const { t, l } = useI18n();
  return (
    <Link href={`/game/${game.slug}`} data-testid={`card-game-${game.slug}`}
      className="soft-card group flex flex-col overflow-hidden rounded-[1.6rem] p-2 transition duration-300 hover:-translate-y-1">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.25rem] bg-secondary">
        <img src={img(game.image)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]" />
        {badge && <span className="absolute start-2 top-2 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-bold text-[hsl(var(--wine))] shadow-sm">{badge}</span>}
        <span className="absolute bottom-2 start-2 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-semibold text-[hsl(var(--wine))]">{l(game.currency)}</span>
      </div>
      <div className="flex flex-1 flex-col px-2 pb-2 pt-3">
        <h3 className="text-base leading-snug md:text-lg" dir="ltr" style={{ textAlign: "start" }}>{game.name}</h3>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground md:text-sm">{l(game.tagline)}</p>
        <span className="mt-3 inline-flex items-center gap-1.5 self-start rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-[hsl(var(--wine))] transition group-hover:bg-primary">
          {t.card.browse}<ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
        </span>
      </div>
    </Link>
  );
}

