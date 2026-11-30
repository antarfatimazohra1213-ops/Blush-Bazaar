import type { ReactNode } from "react";
import { Sparkle } from "./logo";

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <section className="hero-wash relative overflow-hidden">
      <Sparkle className="twinkle absolute end-[12%] top-8 h-5 w-5 text-[hsl(var(--primary))]" />
      <Sparkle className="twinkle absolute end-[30%] bottom-6 h-3 w-3 text-[hsl(var(--rose))]" />
      <div className="mx-auto max-w-6xl px-5 pb-10 pt-10 md:pt-14">
        <p className="rise inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1 text-xs font-bold text-[hsl(var(--wine))] shadow-sm">
          <Sparkle className="h-3 w-3 text-[hsl(var(--primary))]" />{eyebrow}
        </p>
        <h1 className="rise mt-4 max-w-3xl text-4xl leading-[1.08] md:text-6xl" style={{ animationDelay: "60ms" }}>{title}</h1>
        {children && <div className="rise mt-4 max-w-xl text-muted-foreground" style={{ animationDelay: "120ms" }}>{children}</div>}
      </div>
    </section>
  );
}

export function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3" data-scroll-reveal="pending">
      <div>
        <h2 className="text-3xl md:text-4xl">{title}</h2>
        {sub && <p className="mt-1.5 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
