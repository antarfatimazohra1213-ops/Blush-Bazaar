import { Link } from "wouter";

export function Wordmark({ className = "text-[2rem]" }: { className?: string }) {
  return (
    <span className={`relative inline-flex items-baseline font-serif italic leading-none ${className}`}>
      <span className="text-sheen">Lauren</span>
      <span aria-hidden="true" className="ml-0.5 inline-block h-[0.18em] w-[0.18em] rotate-45 rounded-[2px] bg-primary shadow-[0_0_12px_hsl(var(--primary))]" />
    </span>
  );
}

export function Logo() {
  return (
    <Link href="/" className="group flex items-center" aria-label="Lauren home" data-testid="link-logo">
      <span className="transition-transform duration-500 group-hover:-translate-y-0.5"><Wordmark /></span>
    </Link>
  );
}
