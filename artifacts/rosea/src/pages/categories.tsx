import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { categories } from "@/data/categories";
import { products } from "@/data/products";
import { PageHead } from "@/components/shop/page-head";
import { img } from "@/config";
import { usePageMeta } from "@/lib/format";

export default function Categories() {
  usePageMeta("Categories", "Browse Roséa by category: bags, phone accessories, pocket mirrors, stationery and charms.");
  return (
    <>
      <PageHead eyebrow="Categories" title={<>Five little <em className="text-primary">worlds</em></>}>Choose where to start. Each one opens the shop already filtered for you.</PageHead>
      <section className="mx-auto grid max-w-6xl gap-5 px-5 pt-6 sm:grid-cols-2">
        {categories.map((c, i) => {
          const n = products.filter((p) => p.category === c.slug).length;
          return (
            <Link key={c.slug} href={`/shop?category=${c.slug}`} data-testid={`link-category-${c.slug}`}
              className={`rise group relative flex min-h-[220px] overflow-hidden rounded-[2rem] bg-secondary ${i === 0 ? "sm:col-span-2 sm:min-h-[300px]" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
              <img src={img(c.cover)} alt="" loading="lazy" className="absolute inset-y-0 right-0 h-full w-1/2 object-cover transition-transform duration-700 group-hover:scale-105" />
              <div className="relative z-10 flex w-[58%] flex-col justify-between bg-gradient-to-r from-secondary via-secondary to-transparent p-7">
                <span className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">{n} {n === 1 ? "piece" : "pieces"}</span>
                <div>
                  <h2 className="text-3xl md:text-4xl">{c.name}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{c.blurb}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">Explore <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
                </div>
              </div>
            </Link>
          );
        })}
      </section>
    </>
  );
}
