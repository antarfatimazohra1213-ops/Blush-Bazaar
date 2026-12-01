import { useEffect } from "react";
import type { Lang } from "@/lib/i18n";
import type { Game, Package } from "@/data/catalog";

const group = (n: number) => new Intl.NumberFormat("en-US").format(n).replace(/,/g, " ");

export const formatDZD = (n: number, lang: Lang) => `${group(n)} ${lang === "ar" ? "د.ج" : "DZD"}`;
export const priceLabel = (n: number | null, lang: Lang) =>
  n === null || !(n > 0) ? (lang === "ar" ? "السعر عند الطلب" : "Price on request") : formatDZD(n, lang);
export const amountLabel = (game: Game, pkg: Package, lang: Lang) => {
  if (pkg.name) return pkg.name[lang];
  if (pkg.amount === null) throw new Error(`Package ${pkg.id} is missing a display name`);
  return `${group(pkg.amount)} ${game.currency[lang]}`;
};

function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

const CANONICAL_SITE_URL = "https://celestia-store.replit.app/";
const SOCIAL_PREVIEW_URL = new URL("social-preview.jpg", CANONICAL_SITE_URL).href;
const SOCIAL_TITLE = "Celestia Store";
const SOCIAL_DESCRIPTION = "Shop mobile game top-ups in Algeria with Celestia Store. Choose your game package and confirm every order personally on WhatsApp.";

export function usePageMeta(title: string, description: string, suffix: string) {
  useEffect(() => {
    const full = `${title} | ${suffix}`;
    document.title = full;
    setMeta("name", "description", description);
    setMeta("property", "og:title", SOCIAL_TITLE);
    setMeta("property", "og:description", SOCIAL_DESCRIPTION);
    setMeta("property", "og:image", SOCIAL_PREVIEW_URL);
    setMeta("property", "og:image:secure_url", SOCIAL_PREVIEW_URL);
    setMeta("property", "og:url", CANONICAL_SITE_URL);
    setMeta("name", "twitter:title", SOCIAL_TITLE);
    setMeta("name", "twitter:description", SOCIAL_DESCRIPTION);
    setMeta("name", "twitter:image", SOCIAL_PREVIEW_URL);
  }, [title, description, suffix]);
}

/** Algerian mobile: 05/06/07 + 8 digits, optionally +213 / 00213 / 213 prefix */
export function normalizeDzPhone(input: string): string | null {
  const d = input.replace(/[\s.\-()]/g, "").replace(/[٠-٩۰-۹]/g, (c) => {
    const codePoint = c.charCodeAt(0);
    const zeroCodePoint = codePoint >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(codePoint - zeroCodePoint);
  });
  const m = d.match(/^(?:\+213|00213|213|0)([567]\d{8})$/);
  return m ? `0${m[1]}` : null;
}

/** Normalize for bilingual search: lowercase, strip Arabic diacritics/tatweel, unify alef/ya/ta marbuta. */
export function norm(s: string) {
  return s.toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
