/**
 * LAUREN CATALOG — the single source of truth for games, packages and prices.
 * See CATALOG.md. Edit this file, then republish so every visitor sees the change.
 *
 * priceDzd: a positive number in Algerian dinar, or null = "Price on request".
 * Never use 0 to mean unknown. Package names/amounts are editable listings;
 * availability and fulfillment are always confirmed on WhatsApp.
 */

export type Category = "MOBA" | "Open-world RPG" | "Battle royale" | "Romance" | "Sandbox";

export type ServerField =
  | { kind: "select"; label: string; options: string[] }
  | { kind: "text"; label: string; placeholder: string; hint?: string };

export type Package = {
  /** Stable id used in saved carts. Do not reuse an id for a different package. */
  id: string;
  name: string;
  amount: number;
  priceDzd: number | null;
};

export type Game = {
  slug: string;
  name: string;
  currency: string;
  category: Category;
  image: string;
  tagline: string;
  description: string;
  accountLabel: string;
  accountPlaceholder: string;
  accountHint: string;
  server: ServerField | null;
  /** Extra caution shown on the game page and checkout. */
  note?: string;
  packages: Package[];
};

export const CATEGORIES: Category[] = ["MOBA", "Open-world RPG", "Battle royale", "Romance", "Sandbox"];

const pk = (id: string, amount: number, currency: string, priceDzd: number | null = null): Package => ({
  id, amount, name: `${amount.toLocaleString("en-US")} ${currency}`, priceDzd,
});

export const GAMES: Game[] = [
  {
    slug: "mobile-legends",
    name: "Mobile Legends: Bang Bang",
    currency: "Diamonds",
    category: "MOBA",
    image: "mlbb.jpg",
    tagline: "Diamonds for skins, passes and your next climb.",
    description: "Request Diamonds for your Mobile Legends: Bang Bang account. Share your User ID and Zone ID and we confirm the package and price with you before anything is processed.",
    accountLabel: "User ID",
    accountPlaceholder: "e.g. 123456789",
    accountHint: "Found on your in-game profile, before the brackets.",
    server: { kind: "text", label: "Zone ID", placeholder: "e.g. 2041", hint: "The number in brackets next to your User ID." },
    packages: [
      pk("mlbb-86", 86, "Diamonds"), pk("mlbb-172", 172, "Diamonds"), pk("mlbb-257", 257, "Diamonds"),
      pk("mlbb-344", 344, "Diamonds"), pk("mlbb-514", 514, "Diamonds"), pk("mlbb-706", 706, "Diamonds"),
      pk("mlbb-1412", 1412, "Diamonds"),
    ],
  },
  {
    slug: "genshin-impact",
    name: "Genshin Impact",
    currency: "Genesis Crystals",
    category: "Open-world RPG",
    image: "genshin.jpg",
    tagline: "Genesis Crystals for wishes and Teyvat treasures.",
    description: "Request Genesis Crystals for your Genshin Impact account. We need your UID and server so we can confirm availability and price with you first.",
    accountLabel: "UID",
    accountPlaceholder: "e.g. 712345678",
    accountHint: "Shown at the bottom-right of your game screen.",
    server: { kind: "select", label: "Server", options: ["America", "Europe", "Asia", "TW, HK, MO"] },
    packages: [
      pk("gi-60", 60, "Genesis Crystals"), pk("gi-330", 330, "Genesis Crystals"), pk("gi-1090", 1090, "Genesis Crystals"),
      pk("gi-2240", 2240, "Genesis Crystals"), pk("gi-3880", 3880, "Genesis Crystals"), pk("gi-8080", 8080, "Genesis Crystals"),
    ],
  },
  {
    slug: "honkai-star-rail",
    name: "Honkai: Star Rail",
    currency: "Oneiric Shards",
    category: "Open-world RPG",
    image: "hsr.jpg",
    tagline: "Oneiric Shards for your next stop on the Express.",
    description: "Request Oneiric Shards for your Honkai: Star Rail account. Share your UID and server; we reply with availability and price before fulfillment.",
    accountLabel: "UID",
    accountPlaceholder: "e.g. 801234567",
    accountHint: "Visible in your Trailblazer profile.",
    server: { kind: "select", label: "Server", options: ["America", "Europe", "Asia", "TW, HK, MO"] },
    packages: [
      pk("hsr-60", 60, "Oneiric Shards"), pk("hsr-330", 330, "Oneiric Shards"), pk("hsr-1090", 1090, "Oneiric Shards"),
      pk("hsr-2240", 2240, "Oneiric Shards"), pk("hsr-3880", 3880, "Oneiric Shards"), pk("hsr-8080", 8080, "Oneiric Shards"),
    ],
  },
  {
    slug: "wuthering-waves",
    name: "Wuthering Waves",
    currency: "Lunites",
    category: "Open-world RPG",
    image: "wuwa.jpg",
    tagline: "Lunites for convenes and resonance.",
    description: "Request Lunites for your Wuthering Waves account. Share your UID and server and we confirm everything on WhatsApp first.",
    accountLabel: "UID",
    accountPlaceholder: "e.g. 900123456",
    accountHint: "Found in your in-game profile.",
    server: { kind: "select", label: "Server", options: ["America", "Europe", "Asia", "SEA", "HMT"] },
    packages: [
      pk("ww-60", 60, "Lunites"), pk("ww-300", 300, "Lunites"), pk("ww-980", 980, "Lunites"),
      pk("ww-1980", 1980, "Lunites"), pk("ww-3280", 3280, "Lunites"), pk("ww-6480", 6480, "Lunites"),
    ],
  },
  {
    slug: "love-and-deepspace",
    name: "Love and Deepspace",
    currency: "Aurum",
    category: "Romance",
    image: "lads.jpg",
    tagline: "Aurum for memories, outfits and moments.",
    description: "Request Aurum for Love and Deepspace. Share your account ID and region; the available top-up method depends on your region, so we confirm whether and how it can be fulfilled before anything else.",
    accountLabel: "Account ID",
    accountPlaceholder: "Your in-game ID",
    accountHint: "Found in your profile or settings.",
    server: { kind: "text", label: "Region / server", placeholder: "e.g. Global, Asia", hint: "As shown in your game settings." },
    note: "Fulfillment for Love and Deepspace depends on region and current availability. We confirm the method with you on WhatsApp; an ID-based top-up is not guaranteed.",
    packages: [
      pk("lads-60", 60, "Aurum"), pk("lads-300", 300, "Aurum"), pk("lads-980", 980, "Aurum"),
      pk("lads-1980", 1980, "Aurum"), pk("lads-3280", 3280, "Aurum"), pk("lads-6480", 6480, "Aurum"),
    ],
  },
  {
    slug: "pubg-mobile",
    name: "PUBG Mobile",
    currency: "UC",
    category: "Battle royale",
    image: "pubg.jpg",
    tagline: "UC for Royale Pass, crates and drops.",
    description: "Request UC for your PUBG Mobile account. Share your Character ID and we confirm availability and price with you first.",
    accountLabel: "Character ID",
    accountPlaceholder: "e.g. 5123456789",
    accountHint: "Tap your avatar in the lobby to see it.",
    server: null,
    packages: [
      pk("pubg-60", 60, "UC"), pk("pubg-325", 325, "UC"), pk("pubg-660", 660, "UC"),
      pk("pubg-1800", 1800, "UC"), pk("pubg-3850", 3850, "UC"), pk("pubg-8100", 8100, "UC"),
    ],
  },
  {
    slug: "roblox",
    name: "Roblox",
    currency: "Robux",
    category: "Sandbox",
    image: "roblox.jpg",
    tagline: "Robux for experiences, items and style.",
    description: "Request Robux for your Roblox account. Share your Roblox username; the method (for example a gift card or another route) is confirmed with you on WhatsApp.",
    accountLabel: "Roblox username",
    accountPlaceholder: "e.g. lauren_plays",
    accountHint: "Your username, not your display name.",
    server: null,
    note: "Roblox fulfillment method and availability are confirmed with you on WhatsApp. We never ask for your password or login codes.",
    packages: [
      pk("rbx-400", 400, "Robux"), pk("rbx-800", 800, "Robux"), pk("rbx-1700", 1700, "Robux"),
      pk("rbx-4500", 4500, "Robux"), pk("rbx-10000", 10000, "Robux"),
    ],
  },
];

/**
 * Real offers only. Leave empty when nothing is running.
 * Example: { gameSlug: "pubg-mobile", packageId: "pubg-660", title: "Weekend pick", detail: "Ask us about this one" }
 */
export type Offer = { gameSlug: string; packageId: string; title: string; detail: string };
export const OFFERS: Offer[] = [];

export const getGame = (slug: string) => GAMES.find((g) => g.slug === slug);
export const getPackage = (game: Game, id: string) => game.packages.find((p) => p.id === id);
export const isPriced = (p: Package): p is Package & { priceDzd: number } =>
  typeof p.priceDzd === "number" && Number.isFinite(p.priceDzd) && p.priceDzd > 0;
export const lowestPrice = (g: Game) => {
  const prices = g.packages.filter(isPriced).map((p) => p.priceDzd);
  return prices.length ? Math.min(...prices) : null;
};
