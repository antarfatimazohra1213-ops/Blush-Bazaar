import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Search, ShoppingBag, X, MessageCircle } from "lucide-react";
import { Logo, Wordmark } from "./logo";
import { useCart } from "@/lib/cart";
import { STORE, waLink } from "@/config";
import { GAMES } from "@/data/catalog";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/games", label: "Games" },
  { href: "/offers", label: "Offers" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact" },
];

function SearchBox({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [, navigate] = useLocation();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(q.trim() ? `/games?q=${encodeURIComponent(q.trim())}` : "/games");
    setQ("");
    onDone?.();
  };
  return (
    <form role="search" onSubmit={submit} className="relative w-full">
      <label htmlFor={autoFocus ? "site-search" : "site-search-m"} className="sr-only">Search games</label>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input id={autoFocus ? "site-search" : "site-search-m"} autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="Search Genshin, UC, Robux..." data-testid="input-site-search"
        className="h-12 w-full rounded-full border border-input bg-card pl-11 pr-4 text-sm outline-none transition focus:border-primary" />
    </form>
  );
}

function Header() {
  const [location] = useLocation();
  const { count } = useCart();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const prevCount = useRef(count);
  const [bump, setBump] = useState(0);

  useEffect(() => { setMenu(false); setSearch(false); }, [location]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { if (count > prevCount.current) setBump((b) => b + 1); prevCount.current = count; }, [count]);
  useEffect(() => {
    document.body.style.overflow = menu ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); setSearch(false); } };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [menu]);

  const isActive = (href: string) => (href === "/" ? location === "/" : location.startsWith(href) || (href === "/games" && location.startsWith("/game/")));

  return (
    <header className={`sticky top-0 z-40 transition-all duration-300 ${scrolled ? "border-b border-border/70 bg-background/80 backdrop-blur-xl" : "border-b border-transparent"}`}>
      <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-5">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 rounded-full border border-border/70 bg-card/50 p-1 backdrop-blur md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} data-testid={`link-nav-${n.label.toLowerCase()}`}
              className={`relative rounded-full px-4 py-2 text-sm font-medium transition-colors ${isActive(n.href) ? "text-primary-foreground" : "text-foreground/70 hover:text-foreground"}`}>
              {isActive(n.href) && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-primary" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setSearch((s) => !s)} aria-label="Search games" aria-expanded={search} data-testid="button-search"
            className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-secondary active:scale-95"><Search className="h-5 w-5" /></button>
          <Link href="/cart" aria-label={`Cart, ${count} items`} data-testid="link-cart"
            className="relative grid h-11 w-11 place-items-center rounded-full transition hover:bg-secondary active:scale-95">
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <motion.span key={bump} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}
                className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground shadow-[0_0_14px_hsl(var(--primary)/.7)]" data-testid="text-cart-count">{count}</motion.span>
            )}
          </Link>
          <button type="button" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} data-testid="button-menu"
            className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-secondary md:hidden"><Menu className="h-5 w-5" /></button>
        </div>
      </div>

      <AnimatePresence>
        {search && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}
            className="border-t border-border/60 bg-background/95 backdrop-blur-xl">
            <div className="mx-auto max-w-2xl px-5 py-4"><SearchBox autoFocus onDone={() => setSearch(false)} /></div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {menu && (
          <motion.div className="fixed inset-0 z-50 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMenu(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label="Menu"
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 320, damping: 34 }}
              className="absolute right-0 top-0 flex h-[100dvh] w-[86%] max-w-sm flex-col border-l border-border bg-background p-6">
              <div className="flex items-center justify-between">
                <Logo />
                <button type="button" onClick={() => setMenu(false)} aria-label="Close menu" data-testid="button-close-menu"
                  className="grid h-11 w-11 place-items-center rounded-full bg-secondary"><X className="h-5 w-5" /></button>
              </div>
              <div className="mt-8"><SearchBox onDone={() => setMenu(false)} /></div>
              <nav aria-label="Mobile" className="mt-6 flex flex-col">
                {NAV.map((n, i) => (
                  <motion.div key={n.href} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * i + 0.1 }}>
                    <Link href={n.href} data-testid={`link-mobile-${n.label.toLowerCase()}`}
                      className={`flex items-baseline justify-between border-b border-border py-4 font-serif text-4xl ${isActive(n.href) ? "italic text-primary" : ""}`}>
                      {n.label}<span className="font-mono text-[10px] text-muted-foreground">0{i + 1}</span>
                    </Link>
                  </motion.div>
                ))}
              </nav>
              <a href={waLink()} target="_blank" rel="noopener noreferrer" data-testid="link-menu-whatsapp" className="mt-auto flex items-center justify-center gap-2 rounded-full bg-primary py-4 text-sm font-semibold text-primary-foreground">
                <MessageCircle className="h-4 w-4" /> Message Lauren on WhatsApp
              </a>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-28 border-t border-border bg-[hsl(290_35%_4%)]">
      <div className="hairline" />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Wordmark className="text-5xl" />
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">An independent Algerian store for game top-up requests. Every request is reviewed and confirmed personally on WhatsApp before anything is processed.</p>
        </div>
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Games</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {GAMES.map((g) => <li key={g.slug}><Link href={`/game/${g.slug}`} className="text-foreground/80 hover:text-primary">{g.name}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Help</h2>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link href="/offers" className="text-foreground/80 hover:text-primary">Offers</Link></li>
            <li><Link href="/faq" className="text-foreground/80 hover:text-primary">FAQ</Link></li>
            <li><Link href="/contact" className="text-foreground/80 hover:text-primary">Contact</Link></li>
            <li><Link href="/cart" className="text-foreground/80 hover:text-primary">Your cart</Link></li>
            <li><a href={waLink()} target="_blank" rel="noopener noreferrer" className="text-foreground/80 hover:text-primary" data-testid="link-footer-whatsapp">WhatsApp {STORE.whatsappDisplay}</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <div className="mx-auto max-w-6xl space-y-2 px-5 py-6 text-xs text-muted-foreground">
          <p>Lauren is an independent store and is not affiliated with, endorsed by or sponsored by any game publisher. Game names and trademarks belong to their respective owners. Artwork on this site is original illustration inspired by each game, not official art.</p>
          <p>© {new Date().getFullYear()} Lauren · Algeria · Prices in Algerian dinar when listed. No online payment is taken on this site. We never ask for passwords or login codes.</p>
        </div>
      </div>
    </footer>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location]);
  return (
    <div className="flex min-h-[100dvh] flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">Skip to content</a>
      <Header />
      <main id="main" className="flex-1">
        <motion.div key={location} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}>
          {children}
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
