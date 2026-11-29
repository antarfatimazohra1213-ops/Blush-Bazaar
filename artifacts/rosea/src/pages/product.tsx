import { useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Check, MessageCircle, ShoppingBag } from "lucide-react";
import { getProduct, products } from "@/data/products";
import { getCategory } from "@/data/categories";
import { useCart } from "@/lib/cart";
import { formatDZD, usePageMeta } from "@/lib/format";
import { QtyStepper } from "@/components/shop/qty-stepper";
import { ProductCard } from "@/components/shop/product-card";
import { STORE, img, waLink } from "@/config";

export default function ProductPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const product = getProduct(slug);
  const { add } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  usePageMeta(product ? product.name : "Piece not found", product ? `${product.short} ${formatDZD(product.price)} at Roséa.` : "This Roséa piece is not available.");

  if (!product) {
    return (
      <div className="mx-auto max-w-lg px-5 py-24 text-center">
        <p className="font-serif text-5xl italic text-primary">Not available</p>
        <p className="mt-3 text-muted-foreground">This piece is not in our collection right now. It may have been removed or the link is incorrect.</p>
        <Link href="/shop" className="mt-8 inline-block rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground">Back to the shop</Link>
      </div>
    );
  }
  const cat = getCategory(product.category);
  const related = [...products.filter((p) => p.slug !== product.slug && p.category === product.category), ...products.filter((p) => p.category !== product.category)].slice(0, 4);

  const onAdd = () => {
    add(product.slug, qty);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1600);
  };

  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pt-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link href="/shop" className="inline-flex items-center gap-1 hover:text-primary"><ArrowLeft className="h-4 w-4" /> Shop</Link>
          <span>/</span>
          {cat && <Link href={`/shop?category=${cat.slug}`} className="hover:text-primary">{cat.name}</Link>}
        </nav>
        <div className="mt-6 grid gap-10 md:grid-cols-2 md:gap-14">
          <div className="rise overflow-hidden rounded-t-[999px] rounded-b-[2.5rem] bg-secondary">
            <img src={img(product.image)} alt={product.name} className="aspect-[4/5] w-full object-cover" data-testid="img-product" />
          </div>
          <div className="rise md:pt-10" style={{ animationDelay: "120ms" }}>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">{cat?.name}</p>
            <h1 className="mt-3 text-4xl leading-tight md:text-5xl" data-testid="text-product-name">{product.name}</h1>
            <p className="mt-4 text-2xl font-semibold text-primary" data-testid="text-product-price">{formatDZD(product.price)}</p>
            <p className="mt-6 leading-relaxed text-foreground/80">{product.description}</p>
            <ul className="mt-6 space-y-2">
              {product.details.map((d) => (
                <li key={d} className="flex items-center gap-3 text-sm"><span className="grid h-5 w-5 place-items-center rounded-full bg-secondary text-primary"><Check className="h-3 w-3" /></span>{d}</li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <QtyStepper value={qty} onChange={setQty} label="Quantity" id="product" />
              <button type="button" onClick={onAdd} data-testid="button-add-to-cart"
                className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full px-8 font-semibold text-primary-foreground transition-all active:scale-[0.98] ${added ? "bg-foreground" : "bg-primary hover:-translate-y-0.5"}`}>
                {added ? <><Check className="h-4 w-4" /> Added to cart</> : <><ShoppingBag className="h-4 w-4" /> Add to cart · {formatDZD(product.price * qty)}</>}
              </button>
            </div>
            {added && <Link href="/cart" className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4">View cart</Link>}
            <div className="mt-8 rounded-2xl bg-secondary p-5 text-sm text-secondary-foreground">
              <p className="font-semibold">{STORE.deliveryNote}.</p>
              <p className="mt-1 text-muted-foreground">Orders are sent through WhatsApp, where we confirm availability and the delivery fee for your wilaya.</p>
              <a href={waLink(`Hello Roséa, I have a question about the ${product.name}.`)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 font-semibold text-primary" data-testid="link-ask-whatsapp">
                <MessageCircle className="h-4 w-4" /> Ask about this piece
              </a>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 pt-24">
        <h2 className="text-3xl md:text-4xl">You may also <em className="text-primary">love</em></h2>
        <div className="mt-8 grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {related.map((p, i) => <ProductCard key={p.slug} product={p} index={i} />)}
        </div>
      </section>
    </>
  );
}
