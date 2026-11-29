/**
 * CELESTIA CATALOG — single source of truth for games, packages and prices. See CATALOG.md.
 *
 * priceDzd: a positive number in Algerian dinar, or null = "Price on request".
 * Never use 0 to mean unknown. Package amounts are ILLUSTRATIVE/editable listings
 * until the owner supplies real packages; everything is confirmed on WhatsApp.
 * Package ids are stable (saved carts use them) — never reuse an id for a different package.
 */
import type { L } from "@/lib/i18n";

export type CategoryId = "moba" | "rpg" | "battle-royale" | "romance" | "sandbox";
export const CATEGORIES: CategoryId[] = ["moba", "rpg", "battle-royale", "romance", "sandbox"];

export type ServerField =
  | { kind: "select"; label: L; options: { value: string; label: L }[] }
  | { kind: "text"; label: L; placeholder: L; hint?: L };

export type Package = { id: string; amount: number; priceDzd: number | null };

export type Game = {
  slug: string;
  name: string;
/** Localized name and aliases used by search. */
  nameAr: string;
  aliases: string[];
  currency: L;
  category: CategoryId;
  image: string;
  /** Editorial selections (not sales ranking). */
  featured: boolean;
  popular: boolean;
  tagline: L;
  description: L;
  accountLabel: L;
  accountPlaceholder: L;
  accountHint: L;
  server: ServerField | null;
  note?: L;
  packages: Package[];
};

const pk = (id: string, amount: number, priceDzd: number | null = null): Package => ({ id, amount, priceDzd });

const REGIONS = (extra: string[] = []) => [
  { value: "America", label: { en: "America", ar: "أمريكا", fr: "Amérique" } },
  { value: "Europe", label: { en: "Europe", ar: "أوروبا", fr: "Europe" } },
  { value: "Asia", label: { en: "Asia", ar: "آسيا", fr: "Asie" } },
  ...extra.map((v) => ({ value: v, label: { en: v, ar: v, fr: v } })),
];

export const GAMES: Game[] = [
  {
    slug: "mobile-legends", name: "Mobile Legends: Bang Bang", nameAr: "موبايل ليجندز", aliases: ["mlbb", "ml", "موبايل ليجند", "ماسات", "diamants"],
    currency: { en: "Diamonds", ar: "ماسة", fr: "Diamants" }, category: "moba", image: "mlbb.jpg", featured: true, popular: true,
    tagline: { en: "Diamonds for skins, passes and your next climb.", ar: "ماسات للأزياء والتذاكر وصعود جديد.", fr: "Des diamants pour les apparences, les passes et votre prochaine progression." },
    description: {
      en: "Request Diamonds for your Mobile Legends: Bang Bang account. Share your User ID and Zone ID and we confirm the package and price with you before anything is processed.",
      ar: "يمكن طلب الماسات لحساب Mobile Legends. أدخل معرّف المستخدم ورقم المنطقة لتأكيد الباقة والسعر قبل التنفيذ.",
      fr: "Demandez des diamants pour votre compte Mobile Legends: Bang Bang. Indiquez votre identifiant de joueur et votre Zone ID ; nous confirmerons le pack et son prix avant toute opération.",
    },
    accountLabel: { en: "User ID", ar: "معرّف المستخدم", fr: "Identifiant de joueur" }, accountPlaceholder: { en: "e.g. 123456789", ar: "مثال: 123456789", fr: "Ex. : 123456789" },
    accountHint: { en: "Found on your in-game profile, before the brackets.", ar: "يظهر معرّف المستخدم في الملف داخل اللعبة، قبل القوسين.", fr: "Visible sur votre profil en jeu, avant les parenthèses." },
    server: { kind: "text", label: { en: "Zone ID", ar: "رقم المنطقة (Zone ID)", fr: "ID de zone" }, placeholder: { en: "e.g. 2041", ar: "مثال: 2041", fr: "Ex. : 2041" }, hint: { en: "The number in brackets next to your User ID.", ar: "الرقم بين القوسين بجانب معرّف المستخدم.", fr: "Le nombre entre parenthèses à côté de votre identifiant." } },
    packages: [pk("mlbb-86", 86), pk("mlbb-172", 172), pk("mlbb-257", 257), pk("mlbb-344", 344), pk("mlbb-514", 514), pk("mlbb-706", 706), pk("mlbb-1412", 1412)],
  },
  {
    slug: "genshin-impact", name: "Genshin Impact", nameAr: "جينشين إمباكت", aliases: ["genshin", "gi", "جنشن", "جينشين", "كريستال", "cristaux primaires"],
    currency: { en: "Genesis Crystals", ar: "كريستالة تكوين", fr: "Cristaux primaires" }, category: "rpg", image: "genshin.jpg", featured: true, popular: true,
    tagline: { en: "Genesis Crystals for wishes and Teyvat treasures.", ar: "كريستالات التكوين لأمنياتك وكنوز تيفات.", fr: "Des cristaux primaires pour vos vœux et les trésors de Teyvat." },
    description: {
      en: "Request Genesis Crystals for your Genshin Impact account. We need your UID and server so we can confirm availability and price with you first.",
      ar: "يمكن طلب كريستالات التكوين لحساب Genshin Impact. يلزم رقم UID والسيرفر لتأكيد التوفر والسعر أولًا.",
      fr: "Demandez des cristaux primaires pour votre compte Genshin Impact. Votre UID et votre serveur sont nécessaires pour confirmer la disponibilité et le prix.",
    },
    accountLabel: { en: "UID", ar: "رقم UID", fr: "UID" }, accountPlaceholder: { en: "e.g. 712345678", ar: "مثال: 712345678", fr: "Ex. : 712345678" },
    accountHint: { en: "Shown at the bottom-right of your game screen.", ar: "يظهر أسفل شاشة اللعبة.", fr: "Affiché en bas à droite de l’écran de jeu." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر", fr: "Serveur" }, options: REGIONS(["TW, HK, MO"]) },
    packages: [pk("gi-60", 60), pk("gi-330", 330), pk("gi-1090", 1090), pk("gi-2240", 2240), pk("gi-3880", 3880), pk("gi-8080", 8080)],
  },
  {
    slug: "honkai-star-rail", name: "Honkai: Star Rail", nameAr: "هونكاي ستار ريل", aliases: ["hsr", "honkai", "هونكاي", "ستار ريل", "éclats oniriques"],
    currency: { en: "Oneiric Shards", ar: "شظية حالمة", fr: "Éclats oniriques" }, category: "rpg", image: "hsr.jpg", featured: true, popular: false,
    tagline: { en: "Oneiric Shards for your next stop on the Express.", ar: "شظايا حالمة لمحطتك التالية على القطار.", fr: "Des éclats oniriques pour votre prochaine escale à bord de l’Astral Express." },
    description: {
      en: "Request Oneiric Shards for your Honkai: Star Rail account. Share your UID and server; we reply with availability and price before fulfillment.",
      ar: "يمكن طلب الشظايا الحالمة لحساب Honkai: Star Rail. أدخل UID والسيرفر لمعرفة التوفر والسعر قبل التنفيذ.",
      fr: "Demandez des éclats oniriques pour votre compte Honkai: Star Rail. Indiquez votre UID et votre serveur pour recevoir la disponibilité et le prix avant toute recharge.",
    },
    accountLabel: { en: "UID", ar: "رقم UID", fr: "UID" }, accountPlaceholder: { en: "e.g. 801234567", ar: "مثال: 801234567", fr: "Ex. : 801234567" },
    accountHint: { en: "Visible in your Trailblazer profile.", ar: "يظهر المعرّف في الملف الشخصي داخل اللعبة.", fr: "Visible sur le profil Pionnier en jeu." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر", fr: "Serveur" }, options: REGIONS(["TW, HK, MO"]) },
    packages: [pk("hsr-60", 60), pk("hsr-330", 330), pk("hsr-1090", 1090), pk("hsr-2240", 2240), pk("hsr-3880", 3880), pk("hsr-8080", 8080)],
  },
  {
    slug: "wuthering-waves", name: "Wuthering Waves", nameAr: "وذرينغ ويفز", aliases: ["wuwa", "ww", "ويذرينغ", "لونايت", "lunites"],
    currency: { en: "Lunites", ar: "لونايت", fr: "Lunites" }, category: "rpg", image: "wuwa.jpg", featured: false, popular: false,
    tagline: { en: "Lunites for convenes and resonance.", ar: "لونايت للاستدعاءات والرنين.", fr: "Des Lunites pour vos invocations et résonances." },
    description: {
      en: "Request Lunites for your Wuthering Waves account. Share your UID and server and we confirm everything on WhatsApp first.",
      ar: "يمكن طلب اللونايت لحساب Wuthering Waves. أدخل UID والسيرفر لتأكيد التفاصيل عبر واتساب أولًا.",
      fr: "Demandez des Lunites pour votre compte Wuthering Waves. Indiquez votre UID et votre serveur ; nous confirmerons les détails sur WhatsApp.",
    },
    accountLabel: { en: "UID", ar: "رقم UID", fr: "UID" }, accountPlaceholder: { en: "e.g. 900123456", ar: "مثال: 900123456", fr: "Ex. : 900123456" },
    accountHint: { en: "Found in your in-game profile.", ar: "يمكن العثور على المعرّف في الملف داخل اللعبة.", fr: "Visible sur votre profil en jeu." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر", fr: "Serveur" }, options: REGIONS(["SEA", "HMT"]) },
    packages: [pk("ww-60", 60), pk("ww-300", 300), pk("ww-980", 980), pk("ww-1980", 1980), pk("ww-3280", 3280), pk("ww-6480", 6480)],
  },
  {
    slug: "love-and-deepspace", name: "Love and Deepspace", nameAr: "لوف آند ديب سبيس", aliases: ["lads", "deepspace", "ديب سبيس", "أوروم", "aurum"],
    currency: { en: "Aurum", ar: "أوروم", fr: "Aurum" }, category: "romance", image: "lads.jpg", featured: true, popular: true,
    tagline: { en: "Aurum for memories, outfits and moments.", ar: "أوروم للذكريات والإطلالات واللحظات.", fr: "De l’Aurum pour vos souvenirs, tenues et moments précieux." },
    description: {
      en: "Request Aurum for Love and Deepspace. Share your account ID and region; the top-up method depends on your region, so we confirm whether and how it can be fulfilled first.",
      ar: "يمكن طلب الأوروم للعبة Love and Deepspace. أدخل معرّف الحساب والمنطقة؛ تعتمد طريقة الشحن على المنطقة، ويُؤكَّد مدى توفرها وكيفية تنفيذها أولًا.",
      fr: "Demandez de l’Aurum pour Love and Deepspace. Indiquez l’identifiant du compte et la région. La méthode dépend de la région ; nous confirmerons d’abord si la recharge est possible et comment procéder.",
    },
    accountLabel: { en: "Account ID", ar: "معرّف الحساب", fr: "Identifiant du compte" }, accountPlaceholder: { en: "Your in-game ID", ar: "المعرّف داخل اللعبة", fr: "Identifiant en jeu" },
    accountHint: { en: "Found in your profile or settings.", ar: "يمكن العثور عليه في الملف الشخصي أو الإعدادات.", fr: "Disponible dans votre profil ou vos paramètres." },
    server: { kind: "text", label: { en: "Region / server", ar: "المنطقة / السيرفر", fr: "Région / serveur" }, placeholder: { en: "e.g. Global, Asia", ar: "مثال: Global أو Asia", fr: "Ex. : Global, Asia" }, hint: { en: "As shown in your game settings.", ar: "كما يظهر في إعدادات اللعبة.", fr: "Comme indiqué dans les paramètres du jeu." } },
    note: { en: "Fulfillment depends on region and current availability. We confirm the method on WhatsApp; an ID-based top-up is not guaranteed.", ar: "التنفيذ يعتمد على المنطقة والتوفر الحالي. نؤكد الطريقة عبر واتساب، والشحن عبر المعرّف غير مضمون.", fr: "La recharge dépend de la région et des disponibilités. La méthode sera confirmée sur WhatsApp ; une recharge par identifiant n’est pas garantie." },
    packages: [pk("lads-60", 60), pk("lads-300", 300), pk("lads-980", 980), pk("lads-1980", 1980), pk("lads-3280", 3280), pk("lads-6480", 6480)],
  },
  {
    slug: "pubg-mobile", name: "PUBG Mobile", nameAr: "ببجي موبايل", aliases: ["pubg", "uc", "ببجي", "شدات", "يوسي"],
    currency: { en: "UC", ar: "شدة UC", fr: "UC" }, category: "battle-royale", image: "pubg.jpg", featured: true, popular: true,
    tagline: { en: "UC for Royale Pass, crates and drops.", ar: "شدات للرويال باس والصناديق.", fr: "Des UC pour le Royale Pass, les caisses et les récompenses." },
    description: {
      en: "Request UC for your PUBG Mobile account. Share your Character ID and we confirm availability and price with you first.",
      ar: "يمكن طلب شدات UC لحساب PUBG Mobile. أدخل معرّف الشخصية لتأكيد التوفر والسعر أولًا.",
      fr: "Demandez des UC pour votre compte PUBG Mobile. Indiquez votre identifiant de personnage afin de confirmer la disponibilité et le prix.",
    },
    accountLabel: { en: "Character ID", ar: "معرّف الشخصية", fr: "Identifiant du personnage" }, accountPlaceholder: { en: "e.g. 5123456789", ar: "مثال: 5123456789", fr: "Ex. : 5123456789" },
    accountHint: { en: "Tap your avatar in the lobby to see it.", ar: "يظهر المعرّف عند فتح الصورة الشخصية في الواجهة.", fr: "Ouvrez votre avatar dans le salon pour afficher l’identifiant." },
    server: null,
    packages: [pk("pubg-60", 60), pk("pubg-325", 325), pk("pubg-660", 660), pk("pubg-1800", 1800), pk("pubg-3850", 3850), pk("pubg-8100", 8100)],
  },
  {
    slug: "roblox", name: "Roblox", nameAr: "روبلوكس", aliases: ["robux", "روبكس", "روبوكس"],
    currency: { en: "Robux", ar: "روبوكس", fr: "Robux" }, category: "sandbox", image: "roblox.jpg", featured: true, popular: false,
    tagline: { en: "Robux for experiences, items and style.", ar: "روبوكس للتجارب والعناصر والستايل.", fr: "Des Robux pour vos expériences, objets et styles." },
    description: {
      en: "Request Robux for your Roblox account. Share your Roblox username; the method (for example a gift card) is confirmed with you on WhatsApp.",
      ar: "يمكن طلب روبوكس لحساب Roblox. أدخل اسم المستخدم؛ وتُؤكَّد طريقة الشحن (مثل بطاقة هدية) عبر واتساب.",
      fr: "Demandez des Robux pour votre compte Roblox. Indiquez votre nom d’utilisateur ; la méthode (par exemple une carte cadeau) sera confirmée sur WhatsApp.",
    },
    accountLabel: { en: "Roblox username", ar: "اسم المستخدم في Roblox", fr: "Nom d’utilisateur Roblox" }, accountPlaceholder: { en: "e.g. star_player", ar: "مثال: star_player", fr: "Ex. : star_player" },
    accountHint: { en: "Your username, not your display name.", ar: "اسم المستخدم وليس الاسم الظاهر.", fr: "Votre nom d’utilisateur, pas votre nom d’affichage." },
    server: null,
    note: { en: "Method and availability are confirmed on WhatsApp. We never ask for your password or login codes.", ar: "تُؤكَّد الطريقة والتوفر عبر واتساب. لا نطلب أبدًا كلمة المرور أو رموز الدخول.", fr: "La méthode et la disponibilité sont confirmées sur WhatsApp. Nous ne demandons jamais votre mot de passe ni vos codes de connexion." },
    packages: [pk("rbx-400", 400), pk("rbx-800", 800), pk("rbx-1700", 1700), pk("rbx-4500", 4500), pk("rbx-10000", 10000)],
  },
];

/** Real offers only. Leave empty when nothing is running (see CATALOG.md). */
export type Offer = { gameSlug: string; packageId: string; title: L; detail: L };
export const OFFERS: Offer[] = [];

export const getGame = (slug: string) => GAMES.find((g) => g.slug === slug);
export const getPackage = (game: Game, id: string) => game.packages.find((p) => p.id === id);
export const isPriced = (p: Package): p is Package & { priceDzd: number } =>
  typeof p.priceDzd === "number" && Number.isFinite(p.priceDzd) && p.priceDzd > 0;
export const lowestPrice = (g: Game) => {
  const prices = g.packages.filter(isPriced).map((p) => p.priceDzd);
  return prices.length ? Math.min(...prices) : null;
};
