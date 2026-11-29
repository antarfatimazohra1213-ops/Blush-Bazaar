import { useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import { Search, X } from "lucide-react";
import { CATEGORIES, GAMES, lowestPrice } from "@/data/catalog";
import { GameCard } from "@/components/shop/game-card";
import { PageHead } from "@/components/shop/page-head";
import { usePageMeta } from "@/lib/format";

type Sort = "featured" | "name" | "packages" | "price";

export default function Games() {
  usePageMeta("Games", "Browse every game Lauren handles top-up requests for. Search, filter by genre and open a game to choose a package.");
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const q = params.get("q") ?? "";
  const cat = params.get("category") ?? "";
  const sort = (params.get("sort") as Sort) || "featured";

  const update = (k: string, v: string) => {
    const p = new URLSearchParams(search);
    if (v) p.set(k, v); else p.delete(k);
    const s = p.toString();
    navigate(s ? `/games?${s}` : "/games", { replace: true });
  };

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let r = GAMES.filter((g) => (!cat || g.category === cat) &&
      (!needle || [g.name, g.currency, g.category, ...g.packages.map((p) => p.name)].join(" ").toLowerCase().includes(needle)));
    if (sort === "name") r = [...r].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "packages") r = [...r].sort((a, b) => b.packages.length - a.packages.length);
    if (sort === "price") r = [...r].sort((a, b) => (lowestPrice(a) ?? Infinity) - (lowestPrice(b) ?? Infinity));
    return r;
  }, [q, cat, sort]);

  return (
    <>
      <PageHead eyebrow="Catalog" title={<>Pick your <em className="text-primary">world.</em></>}>
        Seven games, each with several package listings. Open a game to choose a package.
      </PageHead>
      <div className="mx-auto max-w-6xl px-5">
        <div className="glass sticky top-[76px] z-20 flex flex-col gap-3 rounded-3xl p-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="games-q" className="sr-only">Search games</label>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input id="games-q" type="search" value={q} onChange={(e) => update("q", e.target.value)} placeholder="Search by game, currency or amount"
              data-testid="input-games-search" className="h-11 w-full rounded-full border border-input bg-background/60 pl-11 pr-10 text-sm outline-none focus:border-primary" />
            {q && <button type="button" onClick={() => update("q", "")} aria-label="Clear search" data-testid="button-clear-search" className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full hover:bg-secondary"><X className="h-4 w-4" /></button>}
          </div>
          <label htmlFor="games-sort" className="sr-only">Sort</label>
          <select id="games-sort" value={sort} onChange={(e) => update("sort", e.target.value === "featured" ? "" : e.target.value)} data-testid="select-sort"
            className="h-11 rounded-full border border-input bg-background/60 px-4 text-sm outline-none focus:border-primary">
            <option value="featured">Featured</option><option value="name">Name A–Z</option><option value="packages">Most packages</option><option value="price">Lowest listed price</option>
          </select>
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Filter by genre">
          {["", ...CATEGORIES].map((c) => (
            <button key={c || "all"} type="button" onClick={() => update("category", c)} aria-pressed={cat === c} data-testid={`button-category-${c || "all"}`}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm transition ${cat === c ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground/75 hover:border-primary/50"}`}>
              {c || "All games"}
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted-foreground" aria-live="polite" data-testid="text-results">{list.length} {list.length === 1 ? "game" : "games"}</p>
        {list.length === 0 ? (
          <div className="mt-8 rounded-[2rem] border border-dashed border-border p-12 text-center">
            <p className="font-serif text-4xl italic">Nothing matches that yet.</p>
            <p className="mt-2 text-muted-foreground">Try another name, or ask us on WhatsApp if your game is missing.</p>
            <button type="button" onClick={() => navigate("/games", { replace: true })} data-testid="button-reset-filters" className="mt-6 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Reset filters</button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((g, i) => <GameCard key={g.slug} game={g} index={i} />)}
          </div>
        )}
      </div>
    </>
  );
}
