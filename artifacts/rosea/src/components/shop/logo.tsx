import { Link } from "wouter";

export function RoseaMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="hsl(var(--primary))" />
      <path d="M24 13c-3.5 0-6 2.6-6 5.6 0 1.6.7 3 1.8 4-2.6.7-4.3 3-4.3 5.6 0 3.4 3 6.3 8.5 6.3s8.5-2.9 8.5-6.3c0-2.6-1.7-4.9-4.3-5.6 1.1-1 1.8-2.4 1.8-4 0-3-2.5-5.6-6-5.6Z" fill="hsl(345 80% 90%)" />
      <path d="M24 17.5c-1.8 0-3 1.3-3 2.8 0 2 1.7 3.4 3 4.4 1.3-1 3-2.4 3-4.4 0-1.5-1.2-2.8-3-2.8Z" fill="hsl(var(--primary))" opacity=".55" />
      <path d="M24 34.5v6M21 38.5c1.2.3 2.2 1 3 2 .8-1 1.8-1.7 3-2" stroke="hsl(345 80% 90%)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="Roséa home" data-testid="link-logo">
      <span className="transition-transform duration-500 group-hover:rotate-[18deg]"><RoseaMark /></span>
      <span className="leading-none">
        <span className="block font-serif text-2xl italic text-primary">Roséa</span>
        <span className="block text-[9px] font-semibold uppercase tracking-[0.32em] text-muted-foreground">boutique · dz</span>
      </span>
    </Link>
  );
}
