import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Languages, Menu, Search, ShoppingBag, X } from "lucide-react";
import { useClerk, useUser } from "@clerk/react";
import { SiWhatsapp } from "react-icons/si";
import { Logo, Sparkle, Wordmark } from "./logo";
import { SocialIcons } from "./social";
import { useCart } from "@/lib/cart";
import { useI18n } from "@/lib/i18n";
import { STORE, waLink } from "@/config";
import { GAMES } from "@/data/catalog";

function useNav() {
  const { t } = useI18n();
  return [
    { href: "/", label: t.nav.home, id: "home" },
    { href: "/games", label: t.nav.games, id: "games" },
    { href: "/games?popular=1", label: t.nav.popular, id: "popular" },
    { href: "/offers", label: t.nav.offers, id: "offers" },
    { href: "/faq", label: t.nav.faq, id: "faq" },
    { href: "/contact", label: t.nav.contact, id: "contact" },
  ];
}

function useIsActive() {
  const [location] = useLocation();
  const search = useSearch();
  const popular = new URLSearchParams(search).get("popular") === "1";
  return (href: string) => {
    if (href === "/") return location === "/";
    if (href === "/games?popular=1") return location === "/games" && popular;
    if (href === "/games") return (location === "/games" && !popular) || location.startsWith("/game/");
    return location.startsWith(href);
  };
}

function LangSwitch({ className = "" }: { className?: string }) {
  const { t, lang, setLang } = useI18n();
  return (
    <button type="button" onClick={() => setLang(lang === "ar" ? "en" : "ar")} aria-label={t.header.switchLabel} data-testid="button-language"
      lang={lang === "ar" ? "en" : "ar"}
      className={`inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-bold text-[hsl(var(--wine))] transition hover:bg-secondary active:scale-95 ${className}`}>
      <Languages className="h-4 w-4" />{t.header.switchTo}
    </button>
  );
}

function AccountNavigation({ mobile = false, onDone, className = "" }: { mobile?: boolean; onDone?: () => void; className?: string }) {
  const { t } = useI18n();
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();
  if (!isLoaded) return null;

  if (!user) {
    return (
      <nav aria-label={t.auth.accountMenuLabel} className={`${mobile ? "mt-4 flex" : "items-center gap-2"} ${mobile ? "flex" : "hidden lg:flex"} ${className}`}>
        <Link href="/sign-in?next=%2Fadmin" onClick={onDone} data-testid={`link-${mobile ? "mobile-" : ""}login`}
          className={`${mobile ? "w-full justify-center rounded-2xl py-3.5" : "rounded-full px-3 py-2"} btn-outline inline-flex items-center text-sm font-bold`}>
          {t.auth.adminLogin}
        </Link>
      </nav>
    );
  }

  return (
    <nav aria-label={t.auth.accountMenuLabel} className={`${mobile ? "mt-4 grid grid-cols-2 gap-2" : "items-center gap-1"} ${mobile ? "grid" : "hidden lg:flex"} ${className}`}>
      <Link href="/account" onClick={onDone} title={user.fullName || t.auth.account} data-testid={`link-${mobile ? "mobile-" : ""}account`}
        className={`${mobile ? "justify-center rounded-2xl py-3.5" : "max-w-36 rounded-full px-3 py-2"} btn-outline inline-flex items-center truncate text-sm font-bold`}>
        {user.firstName || t.auth.account}
      </Link>
      {mobile && (
        <button type="button" onClick={() => { onDone?.(); void signOut({ redirectUrl: "/" }); }}
          className="btn-rose inline-flex items-center justify-center rounded-2xl py-3.5 text-sm font-bold" data-testid="button-mobile-logout">
          {t.auth.logout}
        </button>
      )}
    </nav>
  );
}

function SearchBox({ onDone, id, autoFocus }: { onDone?: () => void; id: string; autoFocus?: boolean }) {
  const { t } = useI18n();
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
      <label htmlFor={id} className="sr-only">{t.search.label}</label>
      <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input id={id} autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search"
        placeholder={t.search.placeholder} data-testid={`input-${id}`}
        className="h-12 w-full rounded-full border border-input bg-card pe-24 ps-11 text-base outline-none transition focus:border-[hsl(var(--rose))] md:text-sm" />
      <button type="submit" className="btn-rose absolute end-1.5 top-1/2 h-9 -translate-y-1/2 rounded-full px-4 text-xs font-bold" data-testid={`button-submit-${id}`}>{t.search.submit}</button>
    </form>
  );
}

function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, dir } = useI18n();
  const nav = useNav();
  const isActive = useIsActive();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const id = window.setTimeout(() => closeRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onCloseRef.current(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      const f = [...panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,[tabindex]:not([tabindex="-1"])')];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(id); document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open]);

  const off = dir === "rtl" ? "-100%" : "100%";
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div aria-hidden="true" className="absolute inset-0 bg-[hsl(343_40%_20%/.35)] backdrop-blur-[2px]" onClick={onClose} data-testid="overlay-menu" />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-label={t.header.menu}
            initial={{ x: off }} animate={{ x: 0 }} exit={{ x: off }} transition={{ type: "spring", stiffness: 340, damping: 36 }}
            className="absolute end-0 top-0 flex h-[100dvh] w-[86%] max-w-sm flex-col overflow-y-auto rounded-s-[2rem] bg-background p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Wordmark className="text-2xl" />
              <button ref={closeRef} type="button" onClick={onClose} aria-label={t.header.closeMenu} data-testid="button-close-menu"
                className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-6"><SearchBox id="drawer-search" onDone={onClose} /></div>
            <nav aria-label={t.nav.mobile} className="mt-5 flex flex-col gap-1.5">
              {nav.map((n, i) => (
                <motion.div key={n.id} initial={{ opacity: 0, x: dir === "rtl" ? -16 : 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i + 0.08 }}>
                  <Link href={n.href} onClick={onClose} data-testid={`link-mobile-${n.id}`} aria-current={isActive(n.href) ? "page" : undefined}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-lg font-semibold transition ${isActive(n.href) ? "bg-primary text-[hsl(var(--primary-foreground))]" : "text-[hsl(var(--wine))] hover:bg-secondary"}`}>
                    {n.label}<Sparkle className={`h-3 w-3 ${isActive(n.href) ? "opacity-100" : "opacity-0"}`} />
                  </Link>
                </motion.div>
              ))}
              {[{ href: "/reviews", label: t.reviews.nav, id: "reviews" }].map((n, i) => (
                <motion.div key={n.id} initial={{ opacity: 0, x: dir === "rtl" ? -16 : 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * (nav.length + i) + 0.08 }}>
                  <Link href={n.href} onClick={onClose} data-testid={`link-mobile-${n.id}`} aria-current={isActive(n.href) ? "page" : undefined}
                    className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-lg font-semibold transition ${isActive(n.href) ? "bg-primary text-[hsl(var(--primary-foreground))]" : "text-[hsl(var(--wine))] hover:bg-secondary"}`}>
                    {n.label}<Sparkle className={`h-3 w-3 ${isActive(n.href) ? "opacity-100" : "opacity-0"}`} />
                  </Link>
                </motion.div>
              ))}
              <motion.div initial={{ opacity: 0, x: dir === "rtl" ? -16 : 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * (nav.length + 1) + 0.08 }}>
                <Link href="/order-tracking" onClick={onClose} data-testid="link-mobile-order-tracking" aria-current={isActive("/order-tracking") ? "page" : undefined}
                  className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-lg font-semibold transition ${isActive("/order-tracking") ? "bg-primary text-[hsl(var(--primary-foreground))]" : "text-[hsl(var(--wine))] hover:bg-secondary"}`}>
                  {t.orders.trackingMenu}<Sparkle className={`h-3 w-3 ${isActive("/order-tracking") ? "opacity-100" : "opacity-0"}`} />
                </Link>
              </motion.div>
            </nav>
            <AccountNavigation mobile onDone={onClose} />
            <div className="mt-5 flex items-center justify-between rounded-2xl bg-secondary/70 p-3">
              <span className="text-sm font-semibold text-[hsl(var(--wine))]">{t.header.language}</span>
              <LangSwitch />
            </div>
            <div className="mt-auto pt-6">
              <a href={waLink()} target="_blank" rel="noopener noreferrer" data-testid="link-menu-whatsapp"
                className="btn-rose flex items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold"><SiWhatsapp className="h-4 w-4" /> {t.header.whatsapp}</a>
              <SocialIcons className="mt-4 justify-center" />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Header() {
  const { t } = useI18n();
  const [location] = useLocation();
  const search = useSearch();
  const { count } = useCart();
  const nav = useNav();
  const isActive = useIsActive();
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const prevCount = useRef(count);
  const [bump, setBump] = useState(0);
  const scrollFrame = useRef<number | null>(null);

  useEffect(() => { setMenu(false); setSearchOpen(false); }, [location, search]);
  useEffect(() => { if (count > prevCount.current) setBump((b) => b + 1); prevCount.current = count; }, [count]);
  useEffect(() => {
    const update = () => {
      if (scrollFrame.current !== null) return;
      scrollFrame.current = window.requestAnimationFrame(() => {
        scrollFrame.current = null;
        const next = window.scrollY > 12;
        setScrolled((current) => current === next ? current : next);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current);
    };
  }, []);
  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSearchOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  const circle = "relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-card text-[hsl(var(--wine))] transition hover:bg-secondary active:scale-95";

  return (
    <>
      <div className="bg-[hsl(var(--wine))] px-4 py-2 text-center text-[11px] font-semibold leading-snug text-[hsl(30_50%_96%)] sm:text-xs" data-testid="text-announcement">
        <Sparkle className="me-1.5 inline h-3 w-3 -translate-y-px text-[hsl(var(--primary))]" />{t.announce}
      </div>
      <header className={`sticky top-0 z-40 border-b border-border/70 backdrop-blur-xl transition-[background-color,border-color,box-shadow] duration-300 ${scrolled ? "bg-background/95 shadow-[0_10px_28px_-24px_hsl(343_50%_25%/.7)]" : "bg-background/90 shadow-none"}`}>
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-1 px-3 sm:gap-3 sm:px-5">
          <span className="shrink-0"><Logo /></span>
          <nav aria-label={t.nav.main} className="hidden items-center gap-1.5 lg:flex">
            {nav.map((n) => (
              <Link key={n.id} href={n.href} data-testid={`link-nav-${n.id}`} aria-current={isActive(n.href) ? "page" : undefined}
                className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition ${isActive(n.href) ? "border-transparent bg-primary text-[hsl(var(--primary-foreground))] shadow-sm" : "border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"}`}>
                {n.label}
              </Link>
            ))}
            <Link href="/order-tracking" data-testid="link-nav-order-tracking" aria-current={isActive("/order-tracking") ? "page" : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition ${isActive("/order-tracking") ? "border-transparent bg-primary text-[hsl(var(--primary-foreground))] shadow-sm" : "border-border bg-card text-[hsl(var(--wine))] hover:bg-secondary"}`}>
              {t.orders.trackingMenu}
            </Link>
          </nav>
          <AccountNavigation />
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button type="button" onClick={() => setSearchOpen((s) => !s)} aria-label={searchOpen ? t.header.closeSearch : t.header.search} aria-expanded={searchOpen} data-testid="button-search" className={circle}>
              {searchOpen ? <X className="h-[18px] w-[18px]" /> : <Search className="h-[18px] w-[18px]" />}
            </button>
            <div className="hidden lg:block"><LangSwitch /></div>
            <Link href="/cart" aria-label={t.header.cart(count)} data-testid="link-cart"
              className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-3 sm:px-3.5 text-sm font-bold text-[hsl(var(--wine))] transition hover:bg-primary active:scale-95">
              <ShoppingBag className="h-[18px] w-[18px]" /><span className="hidden lg:inline">{t.header.cartShort}</span>
              {count > 0 && (
                <motion.span key={bump} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}
                  className="grid h-5 min-w-5 place-items-center rounded-full bg-[hsl(var(--wine))] px-1 text-[11px] font-bold text-[hsl(30_50%_96%)]" data-testid="text-cart-count"><bdi>{count}</bdi></motion.span>
              )}
            </Link>
            <button type="button" onClick={() => setMenu(true)} aria-label={t.header.openMenu} aria-expanded={menu} aria-haspopup="dialog" data-testid="button-menu" className={`${circle} lg:hidden`}>
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
        <AnimatePresence>
          {searchOpen && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}
              className="border-t border-border/60 bg-background">
              <div className="mx-auto max-w-2xl px-5 py-4"><SearchBox id="site-search" autoFocus onDone={() => setSearchOpen(false)} /></div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      <Drawer open={menu} onClose={() => setMenu(false)} />
    </>
  );
}

function ScrollToTopButton() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const update = () => {
      if (frame.current !== null) return;
      frame.current = window.requestAnimationFrame(() => {
        frame.current = null;
        const next = window.scrollY > 480;
        setVisible((current) => current === next ? current : next);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    };
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.button type="button" aria-label={t.header.scrollTop} title={t.header.scrollTop}
          data-testid="button-scroll-top"
          initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: 6, scale: 0.94 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
          onClick={() => window.scrollTo({
            top: 0,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          })}
          className="btn-rose fixed bottom-5 end-5 z-30 grid h-12 w-12 place-items-center rounded-full shadow-lg"
        >
          <ArrowUp className="h-5 w-5" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

function Footer() {
  const { t, l } = useI18n();
  const nav = useNav();
  return (
    <footer className="mt-24 border-t border-border bg-[hsl(346_60%_95%)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Wordmark className="text-3xl" />
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">{t.footer.desc}</p>
          <SocialIcons className="mt-5" />
        </div>
        <div>
          <h2 className="text-lg">{t.footer.shop}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {nav.map((n) => <li key={n.id}><Link href={n.href} className="text-foreground/75 hover:text-[hsl(var(--wine))]" data-testid={`link-footer-${n.id}`}>{n.label}</Link></li>)}
            <li><Link href="/cart" className="text-foreground/75 hover:text-[hsl(var(--wine))]" data-testid="link-footer-cart">{t.footer.cart}</Link></li>
            <li><Link href="/order-tracking" className="text-foreground/75 hover:text-[hsl(var(--wine))]" data-testid="link-footer-order-tracking">{t.orders.trackingCenterLink}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-lg">{t.footer.games}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {GAMES.map((g) => <li key={g.slug}><Link href={`/game/${g.slug}`} className="text-foreground/75 hover:text-[hsl(var(--wine))]" title={l(g.currency)}><bdi>{g.name}</bdi></Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-lg">{t.footer.contact}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><a href={waLink()} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-foreground/75 hover:text-[hsl(var(--wine))]" data-testid="link-footer-whatsapp"><SiWhatsapp className="h-4 w-4" /><bdi dir="ltr">{STORE.whatsappDisplay}</bdi></a></li>
            <li><Link href="/faq" className="text-foreground/75 hover:text-[hsl(var(--wine))]">{t.nav.faq}</Link></li>
            <li><Link href="/contact" className="text-foreground/75 hover:text-[hsl(var(--wine))]">{t.nav.contact}</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/70">
        <div className="mx-auto max-w-6xl space-y-2 px-5 py-6 text-xs text-muted-foreground">
          <p>{t.footer.disclaimer}</p>
          <p>{t.footer.rights(new Date().getFullYear())}</p>
        </div>
      </div>
    </footer>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [location] = useLocation();
  const search = useSearch();
  const routeKey = `${location}?${search}`;
  const previousRoute = useRef(routeKey);
  const [sparkleRoute, setSparkleRoute] = useState<string | null>(null);

  useEffect(() => { window.scrollTo(0, 0); }, [location]);
  useEffect(() => {
    if (previousRoute.current === routeKey) return;
    previousRoute.current = routeKey;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSparkleRoute(null);
      return;
    }
    setSparkleRoute(routeKey);
    const timeout = window.setTimeout(() => setSparkleRoute(null), 760);
    return () => window.clearTimeout(timeout);
  }, [routeKey]);
  useEffect(() => {
    const root = document.getElementById("main");
    if (!root) return;

    const revealPending = () => {
      root.querySelectorAll<HTMLElement>('[data-scroll-reveal="pending"]')
        .forEach((element) => { element.dataset.scrollReveal = "visible"; });
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      revealPending();
      const changes = new MutationObserver(revealPending);
      changes.observe(root, { childList: true, subtree: true });
      return () => changes.disconnect();
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const element = entry.target as HTMLElement;
        element.dataset.scrollReveal = "visible";
        observer.unobserve(element);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -36px 0px" });
    const observePending = () => {
      root.querySelectorAll<HTMLElement>('[data-scroll-reveal="pending"]')
        .forEach((element) => observer.observe(element));
    };
    observePending();
    const changes = new MutationObserver(observePending);
    changes.observe(root, { childList: true, subtree: true });
    return () => {
      changes.disconnect();
      observer.disconnect();
    };
  }, [routeKey]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-[100dvh] flex-col overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2">{t.header.skip}</a>
      {sparkleRoute && (
        <div key={sparkleRoute} aria-hidden="true" className="route-transition-sparkles pointer-events-none fixed inset-0 z-[60] overflow-hidden">
          {[
            { left: "8%", top: "24%", size: 15, delay: 0, color: "#f3a7bf" },
            { left: "86%", top: "18%", size: 12, delay: 70, color: "#ffd8e4" },
            { left: "92%", top: "44%", size: 17, delay: 130, color: "#e889a8" },
            { left: "6%", top: "58%", size: 11, delay: 190, color: "#f7bfd0" },
            { left: "83%", top: "76%", size: 14, delay: 250, color: "#f3a7bf" },
            { left: "21%", top: "84%", size: 10, delay: 110, color: "#ffd8e4" },
          ].map((star, index) => (
            <svg key={index} className="route-transition-star absolute" style={{
              left: star.left,
              top: star.top,
              width: `${star.size}px`,
              height: `${star.size}px`,
              color: star.color,
              animationDelay: `${star.delay}ms`,
            }} viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 1.8 14.7 9.3 22.2 12 14.7 14.7 12 22.2 9.3 14.7 1.8 12 9.3 9.3Z" />
            </svg>
          ))}
        </div>
      )}
      <Header />
      <main id="main" className="flex-1">
        <motion.div key={location} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}>
          {children}
        </motion.div>
      </main>
      <ScrollToTopButton />
      <Footer />
    </div>
    </MotionConfig>
  );
}
