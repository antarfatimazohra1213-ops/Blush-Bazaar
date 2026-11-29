import { useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import { Search, X } from "lucide-react";
import { products } from "@/data/products";
import { categories, getCategory } from "@/data/categories";
import { ProductCard } from "@/components/shop/product-card";
import { PageHead } from "@/components/shop/page-head";
import { usePageMeta } from "@/lib/format";

const SORTS = [
  { v: "featured", l: "Featured" },
  { v: "newest", l: "Newest" },
  { v: "price-asc", l: "Price: low to high" },
  { v: "price-desc", l: "Price: high to low" },
  { v: "name", l: "Name A–Z" },
];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default function Shop() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const q = params.get("q") ?? "";
  const rawCat = params.get("category") ?? "";
  const cat = getCategory(rawCat) ? rawCat : "";
  const rawSort = params.get("sort") ?? "featured";
  const sort = SORTS.some((s) => s.v === rawSort) ? rawSort : "featured";

  usePageMeta(cat ? `${getCategory(cat)?.name} — Shop` : "Shop", "Browse Roséa's starter collection of bags, phone accessories, pocket mirrors, stationery and charms, priced in DZD.");

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(search);
    for (const [k, v] of Object.entries(patch)) { if (v && !(k === "sort" && v === "featured")) next.set(k, v); else next.delete(k); }
    const s = next.toString();
    navigate(s ? `/shop?${s}` : "/shop", { replace: true });
  };

  const list = useMemo(() => {
    const nq = norm(q.trim());
    let r = products.filter((p) => (!cat || p.category === cat) &&
      (!nq || norm(`${p.name} ${p.short} ${p.description} ${getCategory(p.category)?.name ?? ""}`).includes(nq)));
    r = [...r];
    if (sort === "newest") r.sort((a, b) => b.addedOrder - a.addedOrder);
    if (sort === "price-asc") r.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") r.sort((a, b) => b.price - a.price);
    if (sort === "name") r.sort((a, b) => a.name.localeCompare(b.name));
    return r;
  }, [q, cat, sort]);

  return (
    <>
      <PageHead eyebrow="The shop" title={cat ? <>{getCategory(cat)?.name}</> : <>Everything <em className="text-primary">lovely</em></>}>
        {cat ? getCategory(cat)?.blurb : "Our starter collection of everyday accessories. Search, filter by category or sort to find yours."}
      </PageHead>
      <div className="sticky top-[72px] z-30 border-y border-border/70 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-3 md:flex-row md:items-center">
          <div className="relative md:w-72">
            <label htmlFor="shop-q" className="sr-only">Search the shop</label>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input id="shop-q" type="search" value={q} onChange={(e) => update({ q: e.target.value })} placeholder="Search products" data-testid="input-shop-search"
              className="h-11 w-full rounded-full border border-input bg-card pl-11 pr-10 text-sm outline-none focus:border-primary" />
            {q && <button type="button" aria-label="Clear search" onClick={() => update({ q: "" })} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full hover:bg-secondary"><X className="h-4 w-4" /></button>}
          </div>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-1 md:px-0" role="group" aria-label="Filter by category">
            {[{ slug: "", name: "All" }, ...categories].map((c) => (
              <button key={c.slug || "all"} type="button" onClick={() => update({ category: c.slug })} aria-pressed={cat === c.slug} data-testid={`button-filter-${c.slug || "all"}`}
                className={`h-9 shrink-0 rounded-full px-4 text-sm font-medium transition ${cat === c.slug ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-primary/15"}`}>
                {c.name}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="shop-sort" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sort</label>
            <select id="shop-sort" value={sort} onChange={(e) => update({ sort: e.target.value })} data-testid="select-sort"
              className="h-10 rounded-full border border-input bg-card px-4 text-sm outline-none focus:border-primary">
              {SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
            </select>
          </div>
        </div>
      </div>
      <section className="mx-auto max-w-6xl px-5 pt-8">
        <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="text-result-count">{list.length} {list.length === 1 ? "piece" : "pieces"}{q && <> for “{q}”</>}</p>
        {list.length === 0 ? (
          <div className="mx-auto mt-10 max-w-md rounded-[2rem] bg-secondary p-10 text-center">
            <p className="font-serif text-3xl italic text-primary">Nothing here yet</p>
            <p className="mt-2 text-sm text-muted-foreground">We could not find a match. Try another word or clear the filters.</p>
            <button type="button" onClick={() => navigate("/shop", { replace: true })} data-testid="button-clear-filters" className="mt-6 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Clear filters</button>
          </div>
        ) : (
          <div key={`${cat}-${sort}`} className="mt-6 grid grid-cols-1 gap-x-5 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map((p, i) => <ProductCard key={p.slug} product={p} index={i} />)}
          </div>
        )}
      </section>
    </>
  );
}
