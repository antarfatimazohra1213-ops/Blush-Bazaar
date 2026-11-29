import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, ar, type Dict } from "./dict";

export type Lang = "en" | "ar";
export type L = { en: string; ar: string };

const KEY = "celestia-lang";

function initial(): Lang {
  try {
    const v = window.localStorage.getItem(KEY);
    if (v === "en" || v === "ar") return v;
  } catch { /* storage unavailable */ }
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("ar")) return "ar";
  return "en";
}

type Ctx = { lang: Lang; dir: "ltr" | "rtl"; t: Dict; setLang: (l: Lang) => void; l: (x: L) => string };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (typeof window === "undefined" ? "en" : initial()));
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { window.localStorage.setItem(KEY, l); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  const value = useMemo<Ctx>(() => ({
    lang, dir: lang === "ar" ? "rtl" : "ltr", t: lang === "ar" ? ar : en, setLang, l: (x: L) => x[lang],
  }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const c = useContext(I18nContext);
  if (!c) throw new Error("useI18n must be used inside I18nProvider");
  return c;
}
