import { Link } from "wouter";
import { motion } from "framer-motion";
import { ArrowRight, Gift, MessageCircle, Sparkles } from "lucide-react";
import { products } from "@/data/products";
import { categories } from "@/data/categories";
import { ProductCard } from "@/components/shop/product-card";
import { img } from "@/config";
import { usePageMeta } from "@/lib/format";

const reveal = { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" }, transition: { duration: 0.7, ease: [0.2, 0.7, 0.2, 1] as const } };

export default function Home() {
  usePageMeta("Little things, lovely days", "Roséa is a little Algerian boutique of charming everyday accessories: bags, phone charms, pocket mirrors and stationery, ordered on WhatsApp.");
  const newest = [...products].sort((a, b) => b.addedOrder - a.addedOrder).slice(0, 4);
  const words = ["Bags", "Pocket mirrors", "Phone straps", "Notebooks", "Charms", "Little gifts"];

  return (
    <>
      <section className="ribbon-bg relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:pt-16">
          <div>
            <p className="rise inline-flex items-center gap-2 rounded-full bg-card/80 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
              <Sparkles className="h-3.5 w-3.5" /> The starter collection
            </p>
            <h1 className="rise mt-6 text-[3.1rem] leading-[0.98] sm:text-7xl md:text-[5.4rem]" style={{ animationDelay: "90ms" }}>
              Little things,<br /><em className="text-primary">lovely</em> days.
            </h1>
            <p className="rise mt-6 max-w-md text-lg text-muted-foreground" style={{ animationDelay: "180ms" }}>
              Soft bags, pocket mirrors, phone charms and pretty stationery, chosen in Algeria for the small moments of your day.
            </p>
            <div className="rise mt-8 flex flex-wrap gap-3" style={{ animationDelay: "270ms" }}>
              <Link href="/shop" data-testid="link-hero-shop" className="group inline-flex h-13 items-center gap-2 rounded-full bg-primary px-7 py-4 font-semibold text-primary-foreground shadow-[0_14px_30px_-12px_hsl(338_62%_44%/.7)] transition hover:-translate-y-0.5">
                Unwrap the shop <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href="/categories" data-testid="link-hero-categories" className="inline-flex items-center rounded-full border border-primary/30 px-7 py-4 font-semibold text-primary transition hover:bg-card">
                Browse categories
              </Link>
            </div>
          </div>
          <motion.div initial={{ opacity: 0, scale: 0.94, rotate: 2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 1, ease: [0.2, 0.7, 0.2, 1] }} className="relative">
            <div className="overflow-hidden rounded-t-[999px] rounded-b-[2.5rem] border-[10px] border-card shadow-[0_40px_80px_-40px_hsl(338_62%_30%/.55)]">
              <img src={img("hero.jpg")} alt="Pink quilted bag, pocket mirror and ribbon-tied gift box on rose satin" className="aspect-[4/5] w-full object-cover" />
            </div>
            <div className="floaty absolute -left-4 bottom-10 rounded-2xl bg-card px-4 py-3 shadow-xl md:-left-10">
              <p className="font-serif text-lg italic text-primary">Wrapped with care</p>
              <p className="text-xs text-muted-foreground">Ordered simply on WhatsApp</p>
            </div>
            <svg className="absolute -right-3 -top-3 h-20 w-20 text-primary md:-right-8" viewBox="0 0 100 100" aria-hidden="true">
              <path id="circ" d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0" fill="none" />
              <text fontSize="11" letterSpacing="3" fill="currentColor"><textPath href="#circ">ROSÉA · BOUTIQUE · ALGÉRIE ·</textPath></text>
            </svg>
          </motion.div>
        </div>
      </section>

      <div className="overflow-hidden border-y border-primary/15 bg-primary py-3 text-primary-foreground" aria-hidden="true">
        <div className="marquee flex w-max gap-10 whitespace-nowrap font-serif text-xl italic">
          {[...words, ...words, ...words, ...words].map((w, i) => (<span key={i} className="flex items-center gap-10">{w}<span className="h-1.5 w-1.5 rounded-full bg-primary-foreground/60" /></span>))}
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <motion.div {...reveal} className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Shop by category</p>
            <h2 className="mt-2 text-4xl md:text-5xl">Find your <em>little</em> thing</h2>
          </div>
          <Link href="/categories" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">All categories</Link>
        </motion.div>
        <div className="mt-10 flex snap-x gap-4 overflow-x-auto pb-4 md:grid md:grid-cols-5 md:overflow-visible">
          {categories.map((c, i) => (
            <motion.div key={c.slug} {...reveal} transition={{ ...reveal.transition, delay: i * 0.07 }} className="w-[58%] shrink-0 snap-start sm:w-[38%] md:w-auto">
              <Link href={`/shop?category=${c.slug}`} data-testid={`link-category-${c.slug}`} className="group block">
                <div className={`overflow-hidden bg-secondary ${i % 2 ? "rounded-[2rem]" : "rounded-t-[999px] rounded-b-[2rem]"}`}>
                  <img src={img(c.cover)} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                </div>
                <p className="mt-3 font-serif text-xl group-hover:text-primary">{c.name}</p>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="bg-card/60 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <motion.div {...reveal} className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Newest finds</p>
              <h2 className="mt-2 text-4xl md:text-5xl">Just unwrapped</h2>
            </div>
            <Link href="/shop?sort=newest" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">See everything new</Link>
          </motion.div>
          <div className="mt-10 grid grid-cols-1 gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {newest.map((p, i) => <ProductCard key={p.slug} product={p} index={i} />)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <motion.div {...reveal} className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">How ordering works</p>
          <h2 className="mx-auto mt-2 max-w-2xl text-4xl md:text-5xl">Like sending a note to a friend</h2>
        </motion.div>
        <ol className="mt-12 grid gap-5 md:grid-cols-[1fr_1.2fr_1fr]">
          {[
            { icon: Gift, t: "Fill your cart", d: "Pick your favourites. Your cart stays saved on this device." },
            { icon: MessageCircle, t: "Send it on WhatsApp", d: "Checkout prepares a tidy order message. You review it and press Send yourself." },
            { icon: Sparkles, t: "We confirm together", d: "We reply to confirm availability, the delivery fee for your wilaya and timing." },
          ].map((s, i) => (
            <motion.li key={s.t} {...reveal} transition={{ ...reveal.transition, delay: i * 0.1 }}
              className={`rounded-[2rem] p-7 ${i === 1 ? "bg-primary text-primary-foreground md:-translate-y-4" : "bg-secondary"}`}>
              <div className="flex items-center justify-between">
                <s.icon className="h-6 w-6" />
                <span className="font-serif text-5xl italic opacity-40">{i + 1}</span>
              </div>
              <h3 className="mt-8 text-2xl">{s.t}</h3>
              <p className={`mt-2 text-sm ${i === 1 ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{s.d}</p>
            </motion.li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-5">
        <motion.div {...reveal} className="relative grid overflow-hidden rounded-[2.5rem] bg-foreground text-background md:grid-cols-2">
          <img src={img("mirror-heart.jpg")} alt="Heart-shaped pink pocket mirror" loading="lazy" className="h-72 w-full object-cover md:h-full" />
          <div className="p-8 md:p-14">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[hsl(345_80%_80%)]">A small note from Roséa</p>
            <h2 className="mt-3 text-4xl leading-tight md:text-5xl">This is our <em>starter</em> collection.</h2>
            <p className="mt-4 text-background/70">We are a new, little boutique. The pieces here are our first selection, and we will keep adding gentle finds as we grow. Have a question about a piece? Just ask us.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop" className="rounded-full bg-[hsl(345_80%_88%)] px-6 py-3 font-semibold text-foreground transition hover:-translate-y-0.5">Shop the collection</Link>
              <Link href="/contact" className="rounded-full border border-background/25 px-6 py-3 font-semibold transition hover:bg-background/10">Contact us</Link>
            </div>
          </div>
        </motion.div>
      </section>
    </>
  );
}
