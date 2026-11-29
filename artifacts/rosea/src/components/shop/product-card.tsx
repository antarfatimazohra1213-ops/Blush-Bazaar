import { useState } from "react";
import { Link } from "wouter";
import { Check, Plus } from "lucide-react";
import type { Product } from "@/data/products";
import { getCategory } from "@/data/categories";
import { useCart } from "@/lib/cart";
import { formatDZD } from "@/lib/format";
import { img } from "@/config";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const onAdd = () => {
    add(product.slug, 1);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };
  return (
    <article className="rise group flex flex-col" style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }} data-testid={`card-product-${product.slug}`}>
      <Link href={`/product/${product.slug}`} className="relative block overflow-hidden rounded-[1.75rem] bg-secondary">
        <img src={img(product.image)} alt={product.name} loading="lazy"
          className="aspect-[4/5] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
        <span className="absolute left-3 top-3 rounded-full bg-card/85 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary backdrop-blur">
          {getCategory(product.category)?.name}
        </span>
      </Link>
      <div className="mt-4 flex flex-1 flex-col px-1">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/product/${product.slug}`} className="font-serif text-lg leading-tight hover:text-primary" data-testid={`link-product-${product.slug}`}>{product.name}</Link>
          <span className="shrink-0 pt-0.5 text-sm font-semibold text-primary" data-testid={`text-price-${product.slug}`}>{formatDZD(product.price)}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{product.short}</p>
        <button type="button" onClick={onAdd} aria-label={`Add ${product.name} to cart`} data-testid={`button-add-${product.slug}`}
          className={`mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-full border text-sm font-semibold transition-all duration-300 active:scale-[0.97] ${added ? "border-primary bg-primary text-primary-foreground" : "border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground"}`}>
          {added ? <><Check className="h-4 w-4" /> Added</> : <><Plus className="h-4 w-4" /> Add to cart</>}
        </button>
      </div>
    </article>
  );
}
