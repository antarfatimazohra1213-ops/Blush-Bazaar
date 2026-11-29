import { useEffect } from "react";
import { img } from "@/config";
import type { Lang } from "@/lib/i18n";
import type { Game, Package } from "@/data/catalog";

const group = (n: number) => new Intl.NumberFormat("en-US").format(n).replace(/,/g, " ");

export const formatDZD = (n: number, lang: Lang) => `${group(n)} ${lang === "ar" ? "د.ج" : "DZD"}`;
export const priceLabel = (n: number | null, lang: Lang) =>
  n === null || !(n > 0) ? (lang === "ar" ? "السعر عند الطلب" : lang === "fr" ? "Prix sur demande" : "Price on request") : formatDZD(n, lang);
export const amountLabel = (game: Game, pkg: Package, lang: Lang) => `${group(pkg.amount)} ${game.currency[lang]}`;

function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

export function usePageMeta(title: string, description: string, suffix: string, image = "hero.jpg") {
  useEffect(() => {
    const full = `${title} | ${suffix}`;
    document.title = full;
    const abs = new URL(img(image), window.location.origin).href;
    setMeta("name", "description", description);
    setMeta("property", "og:title", full);
    setMeta("property", "og:description", description);
    setMeta("property", "og:image", abs);
    setMeta("property", "og:url", window.location.href);
    setMeta("name", "twitter:title", full);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image", abs);
  }, [title, description, suffix, image]);
}

/** Algerian mobile: 05/06/07 + 8 digits, optionally +213 / 00213 / 213 prefix */
export function normalizeDzPhone(input: string): string | null {
  const d = input.replace(/[\s.\-()]/g, "").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  const m = d.match(/^(?:\+213|00213|213|0)([567]\d{8})$/);
  return m ? `0${m[1]}` : null;
}

/** Normalize multilingual search: lowercase, strip Arabic diacritics/tatweel, unify alef/ya/ta marbuta. */
export function norm(s: string) {
  return s.toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
