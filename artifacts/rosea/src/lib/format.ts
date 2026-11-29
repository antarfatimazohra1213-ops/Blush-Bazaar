import { useEffect } from "react";

export const formatDZD = (n: number) => `${new Intl.NumberFormat("fr-DZ").format(n).replace(/\u202f|\u00a0/g, " ")} DZD`;

function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

export function usePageMeta(title: string, description: string) {
  useEffect(() => {
    const full = `${title} | Roséa`;
    document.title = full;
    setMeta("name", "description", description);
    setMeta("property", "og:title", full);
    setMeta("property", "og:description", description);
    setMeta("name", "twitter:title", full);
    setMeta("name", "twitter:description", description);
  }, [title, description]);
}

// Algerian mobile: 05/06/07 + 8 digits, optionally +213 / 00213 / 213 prefix
export function normalizeDzPhone(input: string): string | null {
  const d = input.replace(/[\s.\-()]/g, "");
  const m = d.match(/^(?:\+213|00213|213|0)([567]\d{8})$/);
  return m ? `0${m[1]}` : null;
}
