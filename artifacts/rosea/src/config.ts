export const STORE = {
  name: "Roséa",
  tagline: "Little things, lovely days",
  whatsappNumber: "213652069902",
  whatsappDisplay: "0652 06 99 02",
  currency: "DZD",
  maxQty: 10,
  deliveryNote: "Delivery fee confirmed on WhatsApp",
} as const;

export function waLink(text?: string) {
  const base = `https://wa.me/${STORE.whatsappNumber}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function img(path: string) {
  return `${import.meta.env.BASE_URL.replace(/\/$/, "")}/images/${path}`;
}
