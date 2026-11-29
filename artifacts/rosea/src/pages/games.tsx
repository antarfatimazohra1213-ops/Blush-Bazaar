import { useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import { Search, SearchX } from "lucide-react";
import { CATEGORIES, GAMES, type CategoryId } from "@/data/catalog";
import { useI18n } from "@/lib/i18n";
import { en, ar } from "@/lib/dict";
import { norm, usePageMeta } from "@/lib/format";
import { PageHead } from "@/components/shop/page-head";
import { GameCard } from "@/components/shop/game-card";

type Sort = "featured" | "az" | "za" | "packages";

const NEW_GAME_SLUGS = new Set([
  "free-fire",
  "zenless-zone-zero",
  "neverness-to-everness",
  "identity-v",
  "marvel-rivals",
]);

export default function Games() {
  const { t } = useI18n();
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const q = params.get("q") ?? "";
  const popular = params.get("popular") === "1";
  const catRaw = params.get("cat");
  const cat = (CATEGORIES as string[]).includes(catRaw ?? "") ? (catRaw as CategoryId) : null;
  const sortRaw = params.get("sort");
  const sort: Sort = sortRaw === "az" || sortRaw === "za" || sortRaw === "packages" ? sortRaw : "featured";

  usePageMeta(popular ? t.games.popularTitle : t.meta.gamesTitle, t.meta.gamesDesc, t.meta.suffix);

  const update = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(search);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString();
    navigate(s ? `/games?${s}` : "/games", { replace: true });
  };

  const list = useMemo(() => {
    const nq = norm(q);
    let out = GAMES.filter((g) => {
      if (popular && !g.popular) return false;
      if (cat && g.category !== cat) return false;
      if (!nq) return true;
      const hay = norm([g.name, g.nameAr, ...g.aliases, g.currency.en, g.currency.ar, en.categories[g.category], ar.categories[g.category], g.tagline.en, g.tagline.ar].join(" "));
      return nq.split(" ").every((w) => hay.includes(w));
    });
    if (sort === "az") out = [...out].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "za") out = [...out].sort((a, b) => b.name.localeCompare(a.name));
    if (sort === "packages") out = [...out].sort((a, b) => b.packages.length - a.packages.length);
    return out;
  }, [q, popular, cat, sort]);
  const originalGames = list.filter((game) => !NEW_GAME_SLUGS.has(game.slug));
  const newGames = list.filter((game) => NEW_GAME_SLUGS.has(game.slug));

  const chip = (active: boolean) => `shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${active ? "border-transparent bg-primary text-[hsl(var(--primary-foreground))]" : "border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"}`;

  return (
    <>
      <PageHead eyebrow={t.games.eyebrow} title={popular ? t.games.popularTitle : t.games.title}>{popular ? t.games.popularSub : t.games.sub}</PageHead>
      <div className="mx-auto max-w-6xl px-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <label htmlFor="games-q" className="sr-only">{t.search.label}</label>
            <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input id="games-q" type="search" value={q} onChange={(e) => update({ q: e.target.value || null })} placeholder={t.search.placeholder} data-testid="input-games-search"
              className="h-12 w-full rounded-full border border-input bg-card pe-4 ps-11 text-base outline-none focus:border-[hsl(var(--rose))] md:text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-[hsl(var(--wine))]">
            <span className="shrink-0">{t.games.sort}</span>
            <select value={sort} onChange={(e) => update({ sort: e.target.value === "featured" ? null : e.target.value })} data-testid="select-sort"
              className="h-12 flex-1 rounded-full border border-input bg-card px-4 text-sm outline-none md:flex-none">
              <option value="featured">{t.games.sortFeatured}</option>
              <option value="az">{t.games.sortAz}</option>
              <option value="za">{t.games.sortZa}</option>
              <option value="packages">{t.games.sortPackages}</option>
            </select>
          </label>
        </div>
        <div role="group" aria-label={t.games.filters} className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1">
          <button type="button" className={chip(!cat && !popular)} onClick={() => update({ cat: null, popular: null })} data-testid="filter-all" aria-pressed={!cat && !popular}>{t.games.all}</button>
          <button type="button" className={chip(popular)} onClick={() => update({ popular: popular ? null : "1" })} data-testid="filter-popular" aria-pressed={popular}>{t.games.popularOnly}</button>
          {CATEGORIES.map((c) => (
            <button key={c} type="button" className={chip(cat === c)} onClick={() => update({ cat: cat === c ? null : c })} data-testid={`filter-${c}`} aria-pressed={cat === c}>{t.categories[c]}</button>
          ))}
        </div>
        <p className="mt-5 text-sm text-muted-foreground" aria-live="polite" data-testid="text-results">{t.games.results(list.length)}</p>
        {list.length === 0 ? (
          <div className="soft-card mt-4 flex flex-col items-center rounded-[2rem] px-6 py-14 text-center" data-testid="status-empty-search">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-secondary text-[hsl(var(--wine))]"><SearchX className="h-7 w-7" /></span>
            <h2 className="mt-4 text-2xl">{t.games.emptyTitle}</h2>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t.games.emptyBody}</p>
            <button type="button" onClick={() => navigate("/games", { replace: true })} className="btn-rose mt-6 rounded-full px-6 py-3 text-sm font-bold" data-testid="button-reset-filters">{t.games.reset}</button>
          </div>
        ) : (
          <div className="mt-4 space-y-10">
            {originalGames.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                {originalGames.map((g) => <GameCard key={g.slug} game={g} badge={g.popular ? t.home.popularBadge : undefined} />)}
              </div>
            )}
            {newGames.length > 0 && (
              <section aria-labelledby="games-new-top-up-title" data-testid="section-new-games">
                <h2 id="games-new-top-up-title" className="mb-4 text-2xl text-[hsl(var(--wine))]">{t.games.newGamesTitle}</h2>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {newGames.map((g) => <GameCard key={g.slug} game={g} badge={g.popular ? t.home.popularBadge : undefined} />)}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}
