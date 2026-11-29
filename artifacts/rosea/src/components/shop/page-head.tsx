import type { ReactNode } from "react";

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <section className="ribbon-bg">
      <div className="mx-auto max-w-6xl px-5 pb-10 pt-12 md:pt-16">
        <p className="rise text-xs font-semibold uppercase tracking-[0.3em] text-primary">{eyebrow}</p>
        <h1 className="rise mt-3 max-w-3xl text-4xl leading-[1.05] md:text-6xl" style={{ animationDelay: "80ms" }}>{title}</h1>
        {children && <div className="rise mt-4 max-w-xl text-muted-foreground" style={{ animationDelay: "160ms" }}>{children}</div>}
      </div>
    </section>
  );
}
