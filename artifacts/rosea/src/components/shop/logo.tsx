import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";

export function Sparkle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12 0c.7 5.6 2.4 8.9 12 12-9.6 3.1-11.3 6.4-12 12-.7-5.6-2.4-8.9-12-12C9.6 8.9 11.3 5.6 12 0z" />
    </svg>
  );
}

export function Mark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="cel-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe1e7" /><stop offset="1" stopColor="#efb4c3" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill="url(#cel-g)" />
      <path d="M38 14a19 19 0 1 0 12 32A16 16 0 1 1 38 14z" fill="#7a2343" />
      <path d="M44 18l1.6 4.4L50 24l-4.4 1.6L44 30l-1.6-4.4L38 24l4.4-1.6z" fill="#fdf6f0" />
    </svg>
  );
}

/** Latin wordmark kept in both locales (brand name). */
export function Wordmark({ className = "text-[1.7rem]", showLogoImage = false }: { className?: string; showLogoImage?: boolean }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-2 leading-none ${className}`}>
      {showLogoImage
        ? <img src="/images/celestia-logo.png" alt="" className="h-[1.3em] w-[1.3em] shrink-0 object-contain" />
        : <Mark className="h-[1.3em] w-[1.3em] shrink-0" />}
      <span className="font-[Fraunces,serif] italic tracking-[-0.02em] text-[hsl(var(--wine))]">
        Celest<span className="relative">i<Sparkle className="absolute -top-[0.28em] left-1/2 h-[0.32em] w-[0.32em] -translate-x-1/2 text-[hsl(var(--primary))]" /></span>a <span className="text-[0.62em] not-italic tracking-normal">Store</span>
      </span>
    </span>
  );
}

export function Logo() {
  const { t } = useI18n();
  return (
    <Link href="/" className="group flex items-center rounded-full" aria-label={t.header.home} data-testid="link-logo">
      <span className="transition-transform duration-500 group-hover:-translate-y-0.5"><Wordmark className="text-[1.4rem] sm:text-[1.7rem]" showLogoImage /></span>
    </Link>
  );
}
