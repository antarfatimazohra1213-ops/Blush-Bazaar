import type { ReactNode } from "react";

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative">
      <div className="mx-auto max-w-6xl px-5 pb-8 pt-12 md:pt-16">
        <p className="rise font-mono text-[11px] uppercase tracking-[0.35em] text-accent">{eyebrow}</p>
        <h1 className="rise mt-3 max-w-3xl text-5xl leading-[0.98] md:text-7xl" style={{ animationDelay: "80ms" }}>{title}</h1>
        {children && <div className="rise mt-5 max-w-xl text-muted-foreground" style={{ animationDelay: "160ms" }}>{children}</div>}
      </div>
    </section>
  );
}
