import { useEffect } from "react";
import { img } from "@/config";

export const formatDZD = (n: number) => `${new Intl.NumberFormat("fr-DZ").format(n).replace(/\u202f|\u00a0/g, " ")} DZD`;
export const PRICE_ON_REQUEST = "Price on request";
export const priceLabel = (n: number | null) => (n === null || !(n > 0) ? PRICE_ON_REQUEST : formatDZD(n));

function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

export function usePageMeta(title: string, description: string, image = "hero.jpg") {
  useEffect(() => {
    const full = `${title} | Lauren`;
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
  }, [title, description, image]);
}

// Algerian mobile: 05/06/07 + 8 digits, optionally +213 / 00213 / 213 prefix
export function normalizeDzPhone(input: string): string | null {
  const d = input.replace(/[\s.\-()]/g, "");
  const m = d.match(/^(?:\+213|00213|213|0)([567]\d{8})$/);
  return m ? `0${m[1]}` : null;
}
