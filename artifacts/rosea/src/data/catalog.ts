/**
 * CELESTIA CATALOG — single source of truth for games, packages and prices. See CATALOG.md.
 *
 * priceDzd: a positive number in Algerian dinar, or null = "Price on request".
 * Never use 0 to mean unknown. Package amounts are ILLUSTRATIVE/editable listings
 * until the owner supplies real packages; everything is confirmed on WhatsApp.
 * Package ids are stable (saved carts use them) — never reuse an id for a different package.
 */
import type { L } from "@/lib/i18n";

export type CategoryId = "moba" | "rpg" | "battle-royale" | "romance" | "sandbox" | "action";
export const CATEGORIES: CategoryId[] = ["moba", "rpg", "battle-royale", "romance", "sandbox"];

export type ServerField =
  | { kind: "select"; label: L; options: { value: string; label: L }[] }
  | { kind: "text"; label: L; placeholder: L; hint?: L };

export type Package = { id: string; priceDzd: number | null } & (
  | { amount: number; name?: L }
  | { amount: null; name: L }
);

export type Game = {
  slug: string;
  name: string;
  /** Arabic transliteration + aliases used by search. */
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
  platform?: ServerField | null;
  note?: L;
  packageNote?: L;
  packages: Package[];
};

const pk = (id: string, amount: number, priceDzd: number | null = null, name?: L): Package => ({ id, amount, priceDzd, name });
const namedPk = (id: string, name: L): Package => ({ id, amount: null, priceDzd: null, name });

const REGIONS = (extra: string[] = []) => [
  { value: "America", label: { en: "America", ar: "أمريكا" } },
  { value: "Europe", label: { en: "Europe", ar: "أوروبا" } },
  { value: "Asia", label: { en: "Asia", ar: "آسيا" } },
  ...extra.map((v) => ({ value: v, label: { en: v, ar: v } })),
];

export const GAMES: Game[] = [
  {
    slug: "mobile-legends", name: "Mobile Legends: Bang Bang", nameAr: "موبايل ليجندز", aliases: ["mlbb", "ml", "موبايل ليجند", "ماسات"],
    currency: { en: "Diamonds", ar: "ماسة" }, category: "moba", image: "mlbb.jpg", featured: true, popular: true,
    tagline: { en: "Diamonds for skins, passes and your next climb.", ar: "ماسات للأزياء والتذاكر وصعود جديد." },
    description: {
      en: "Request Diamonds for your Mobile Legends: Bang Bang account. Share your User ID and Zone ID and we confirm the package and price with you before anything is processed.",
      ar: "يمكن طلب الماسات لحساب Mobile Legends. أدخل معرّف المستخدم ورقم المنطقة لتأكيد الباقة والسعر قبل التنفيذ.",
    },
    accountLabel: { en: "User ID", ar: "معرّف المستخدم" }, accountPlaceholder: { en: "e.g. 123456789", ar: "مثال: 123456789" },
    accountHint: { en: "Copy the numeric User ID before the brackets; enter the bracketed Zone ID separately.", ar: "انسخ معرّف المستخدم الرقمي قبل القوسين، وأدخل رقم المنطقة بين القوسين في الحقل المنفصل." },
    server: { kind: "text", label: { en: "Zone ID", ar: "رقم المنطقة (Zone ID)" }, placeholder: { en: "e.g. 2041", ar: "مثال: 2041" }, hint: { en: "Copy the digits in brackets next to your User ID; no fixed length is assumed.", ar: "انسخ الأرقام بين القوسين بجانب معرّف المستخدم؛ لا يُفترض طول محدد." } },
    packages: [pk("mlbb-86", 86), pk("mlbb-172", 172), pk("mlbb-257", 257), pk("mlbb-344", 344), pk("mlbb-514", 514), pk("mlbb-706", 706), pk("mlbb-1412", 1412)],
  },
  {
    slug: "genshin-impact", name: "Genshin Impact", nameAr: "جينشين إمباكت", aliases: ["genshin", "gi", "جنشن", "جينشين", "كريستال"],
    currency: { en: "Genesis Crystals", ar: "كريستالة تكوين" }, category: "rpg", image: "genshin.jpg", featured: true, popular: true,
    tagline: { en: "Genesis Crystals for wishes and Teyvat treasures.", ar: "كريستالات التكوين لأمنياتك وكنوز تيفات." },
    description: {
      en: "Request Genesis Crystals for your Genshin Impact account. We need your UID and server so we can confirm availability and price with you first.",
      ar: "يمكن طلب كريستالات التكوين لحساب Genshin Impact. يلزم رقم UID والسيرفر لتأكيد التوفر والسعر أولًا.",
    },
    accountLabel: { en: "UID", ar: "رقم UID" }, accountPlaceholder: { en: "e.g. 712345678", ar: "مثال: 712345678" },
    accountHint: { en: "Copy the complete numeric UID shown in-game and select the same server. No fixed UID length is enforced here.", ar: "انسخ رقم UID كاملًا كما يظهر داخل اللعبة واختر السيرفر نفسه. لا نفرض طولًا محددًا للمعرّف." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر" }, options: REGIONS(["TW, HK, MO"]) },
    packages: [pk("gi-60", 60), pk("gi-330", 330), pk("gi-1090", 1090), pk("gi-2240", 2240), pk("gi-3880", 3880), pk("gi-8080", 8080)],
  },
  {
    slug: "honkai-star-rail", name: "Honkai: Star Rail", nameAr: "هونكاي ستار ريل", aliases: ["hsr", "honkai", "هونكاي", "ستار ريل"],
    currency: { en: "Oneiric Shards", ar: "شظية حالمة" }, category: "rpg", image: "hsr.jpg", featured: true, popular: false,
    tagline: { en: "Oneiric Shards for your next stop on the Express.", ar: "شظايا حالمة لمحطتك التالية على القطار." },
    description: {
      en: "Request Oneiric Shards for your Honkai: Star Rail account. Share your UID and server; we reply with availability and price before fulfillment.",
      ar: "يمكن طلب الشظايا الحالمة لحساب Honkai: Star Rail. أدخل UID والسيرفر لمعرفة التوفر والسعر قبل التنفيذ.",
    },
    accountLabel: { en: "UID", ar: "رقم UID" }, accountPlaceholder: { en: "e.g. 801234567", ar: "مثال: 801234567" },
    accountHint: { en: "Copy the complete numeric UID shown in-game and select the same server. No fixed UID length is enforced here.", ar: "انسخ رقم UID كاملًا كما يظهر داخل اللعبة واختر السيرفر نفسه. لا نفرض طولًا محددًا للمعرّف." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر" }, options: REGIONS(["TW, HK, MO"]) },
    packages: [pk("hsr-60", 60), pk("hsr-330", 330), pk("hsr-1090", 1090), pk("hsr-2240", 2240), pk("hsr-3880", 3880), pk("hsr-8080", 8080)],
  },
  {
    slug: "wuthering-waves", name: "Wuthering Waves", nameAr: "وذرينغ ويفز", aliases: ["wuwa", "ww", "ويذرينغ", "لونايت"],
    currency: { en: "Lunites", ar: "لونايت" }, category: "rpg", image: "wuwa.jpg", featured: false, popular: false,
    tagline: { en: "Lunites for convenes and resonance.", ar: "لونايت للاستدعاءات والرنين." },
    description: {
      en: "Request Lunites for your Wuthering Waves account. Share your UID and server and we confirm everything on WhatsApp first.",
      ar: "يمكن طلب اللونايت لحساب Wuthering Waves. أدخل UID والسيرفر لتأكيد التفاصيل عبر واتساب أولًا.",
    },
    accountLabel: { en: "UID", ar: "رقم UID" }, accountPlaceholder: { en: "e.g. 900123456", ar: "مثال: 900123456" },
    accountHint: { en: "Copy the complete numeric UID from your profile and choose its matching server; no fixed length is assumed.", ar: "انسخ رقم UID كاملًا من ملفك الشخصي واختر السيرفر المطابق؛ لا يُفترض طول محدد." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر" }, options: REGIONS(["SEA", "HMT"]) },
    packages: [pk("ww-60", 60), pk("ww-300", 300), pk("ww-980", 980), pk("ww-1980", 1980), pk("ww-3280", 3280), pk("ww-6480", 6480)],
  },
  {
    slug: "love-and-deepspace", name: "Love and Deepspace", nameAr: "لوف آند ديب سبيس", aliases: ["lads", "deepspace", "ديب سبيس", "أوروم"],
    currency: { en: "Crystals", ar: "كريستالات" }, category: "romance", image: "lads.jpg", featured: true, popular: true,
    tagline: { en: "Crystals, passes, guaranteed draws and bundles.", ar: "كريستالات وتذاكر وسحوبات مضمونة وباقات." },
    description: {
      en: "Request a listed Love and Deepspace item. Share your Hunter No. and game server; we confirm the exact item, price and availability before fulfillment.",
      ar: "اطلب أحد منتجات Love and Deepspace المدرجة. أدخل رقم Hunter No. وسيرفر اللعبة؛ نؤكد المنتج والسعر والتوفر قبل التنفيذ.",
    },
    accountLabel: { en: "Hunter No. (Player ID)", ar: "رقم Hunter No. (معرّف اللاعب)" }, accountPlaceholder: { en: "Your numeric Hunter No.", ar: "رقم Hunter No. كما يظهر داخل اللعبة" },
    accountHint: { en: "Copy the complete numeric Hunter No. from your in-game profile. Never send your password. ID-based provider listings require this ID and the matching server.", ar: "انسخ رقم Hunter No. كاملًا من ملفك الشخصي داخل اللعبة. لا ترسل كلمة المرور أبدًا. تتطلب قوائم الشحن بالمعرّف هذا الرقم والسيرفر المطابق." },
    server: { kind: "text", label: { en: "Game server / region", ar: "سيرفر اللعبة / المنطقة" }, placeholder: { en: "International - Asia/America/Europe", ar: "International - Asia/America/Europe" }, hint: { en: "Enter the server exactly as shown in-game. Other or regional servers need manual confirmation.", ar: "أدخل اسم السيرفر تمامًا كما يظهر داخل اللعبة. تحتاج السيرفرات الإقليمية أو الأخرى إلى تأكيد يدوي." } },
    // LootBar's current ID-top-up listing names the International-server items and requires Hunter No. + server:
    // https://lootbar.gg/top-up/love-and-deepspace. Taiwan/Macau-specific or unlisted routes remain unconfirmed.
    note: { en: "The reviewed LootBar ID-top-up listing is for the International server and asks for Hunter No. + server. These listed Crystals, passes and packs match its current product names; prices and availability still need WhatsApp confirmation. Other servers and rotating or unlisted items require manual confirmation. Never share your password.", ar: "قائمة LootBar للشحن بالمعرّف التي راجعناها تخص سيرفر International وتتطلب Hunter No. والسيرفر. تطابق الكريستالات والتذاكر والباقات المدرجة أسماء منتجاتها الحالية؛ لكن يجب تأكيد الأسعار والتوفر عبر واتساب. تحتاج السيرفرات الأخرى والمنتجات المؤقتة أو غير المدرجة إلى تأكيد يدوي. لا تشارك كلمة المرور أبدًا." },
    packageNote: { en: "These item names and amounts match LootBar's current listing. DZD prices and availability are confirmed on WhatsApp before fulfillment.", ar: "تطابق أسماء المنتجات والكميات قائمة LootBar الحالية. تُؤكَّد الأسعار بالدينار والتوفر عبر واتساب قبل التنفيذ." },
    packages: [
      pk("lads-60", 60, null, { en: "60 Crystals", ar: "60 كريستالة" }),
      pk("lads-300", 300, null, { en: "300 Crystals + 30 Diamonds", ar: "300 كريستالة + 30 ماسة" }),
      pk("lads-450", 450, null, { en: "450 Crystals + 90 Diamonds", ar: "450 كريستالة + 90 ماسة" }),
      pk("lads-980", 980, null, { en: "980 Crystals + 150 Diamonds", ar: "980 كريستالة + 150 ماسة" }),
      pk("lads-1980", 1980, null, { en: "1980 Crystals + 360 Diamonds", ar: "1980 كريستالة + 360 ماسة" }),
      pk("lads-3280", 3280, null, { en: "3280 Crystals + 720 Diamonds", ar: "3280 كريستالة + 720 ماسة" }),
      pk("lads-6480", 6480, null, { en: "6480 Crystals + 1600 Diamonds", ar: "6480 كريستالة + 1600 ماسة" }),
      namedPk("lads-aurum-pass", { en: "Aurum Pass", ar: "تذكرة أوروم" }),
      namedPk("lads-companionship-pack", { en: "Companionship Pack", ar: "حزمة الرفقة" }),
      namedPk("lads-all-in-one-bundle", { en: "All-In-One Bundle", ar: "الحزمة الشاملة" }),
      namedPk("lads-10-draws-guaranteed", { en: "10 Draws Guaranteed Pack", ar: "حزمة 10 سحوبات مضمونة" }),
      namedPk("lads-140-draws-guaranteed", { en: "140 Draws Guaranteed Pack", ar: "حزمة 140 سحوبة مضمونة" }),
    ],
  },
  {
    slug: "pubg-mobile", name: "PUBG Mobile", nameAr: "ببجي موبايل", aliases: ["pubg", "uc", "ببجي", "شدات", "يوسي"],
    currency: { en: "UC", ar: "شدة UC" }, category: "battle-royale", image: "pubg.jpg", featured: true, popular: true,
    tagline: { en: "UC for Royale Pass, crates and drops.", ar: "شدات للرويال باس والصناديق." },
    description: {
      en: "Request UC for your PUBG Mobile account. Share your Character ID and we confirm availability and price with you first.",
      ar: "يمكن طلب شدات UC لحساب PUBG Mobile. أدخل معرّف الشخصية لتأكيد التوفر والسعر أولًا.",
    },
    accountLabel: { en: "Character ID", ar: "معرّف الشخصية" }, accountPlaceholder: { en: "e.g. 5123456789", ar: "مثال: 5123456789" },
    accountHint: { en: "Copy the complete numeric Character ID from your profile; the game version and regional availability are confirmed before fulfillment.", ar: "انسخ معرّف الشخصية الرقمي كاملًا من ملفك الشخصي؛ يُؤكَّد إصدار اللعبة والتوفر حسب المنطقة قبل التنفيذ." },
    server: null,
    packages: [pk("pubg-60", 60), pk("pubg-325", 325), pk("pubg-660", 660), pk("pubg-1800", 1800), pk("pubg-3850", 3850), pk("pubg-8100", 8100)],
  },
  {
    slug: "roblox", name: "Roblox", nameAr: "روبلوكس", aliases: ["robux", "روبكس", "روبوكس"],
    currency: { en: "Robux", ar: "روبوكس" }, category: "sandbox", image: "roblox.jpg", featured: true, popular: false,
    tagline: { en: "Robux for experiences, items and style.", ar: "روبوكس للتجارب والعناصر والستايل." },
    description: {
      en: "Request Robux for your Roblox account. Share your Roblox username; the method (for example a gift card) is confirmed with you on WhatsApp.",
      ar: "يمكن طلب روبوكس لحساب Roblox. أدخل اسم المستخدم؛ وتُؤكَّد طريقة الشحن (مثل بطاقة هدية) عبر واتساب.",
    },
    accountLabel: { en: "Roblox username", ar: "اسم المستخدم في Roblox" }, accountPlaceholder: { en: "e.g. star_player", ar: "مثال: star_player" },
    accountHint: { en: "Enter your username, not your display name: 3–20 English letters or numbers, with at most one underscore (not at either end).", ar: "أدخل اسم المستخدم لا الاسم الظاهر: من 3 إلى 20 حرفًا إنجليزيًا أو رقمًا، مع شرطة سفلية واحدة كحد أقصى (ليست في البداية أو النهاية)." },
    server: null,
    note: { en: "Method and availability are confirmed on WhatsApp. We never ask for your password or login codes.", ar: "تُؤكَّد الطريقة والتوفر عبر واتساب. لا نطلب أبدًا كلمة المرور أو رموز الدخول." },
    packages: [pk("rbx-400", 400), pk("rbx-800", 800), pk("rbx-1700", 1700), pk("rbx-4500", 4500), pk("rbx-10000", 10000)],
  },
  {
    slug: "free-fire", name: "Free Fire", nameAr: "فري فاير", aliases: ["ff", "freefire", "فري فاير", "جواهر"],
    currency: { en: "Diamonds", ar: "جوهرة" }, category: "battle-royale", image: "free-fire.jpg", featured: false, popular: false,
    tagline: { en: "Diamonds for bundles, passes and personal style.", ar: "جواهر للأطقم والتذاكر واللمسات الخاصة." },
    description: {
      en: "Request Diamonds for your Free Fire account. Share your Player ID; package availability and price are confirmed before anything is processed.",
      ar: "يمكن طلب الجواهر لحساب Free Fire. أرسل معرّف اللاعب، وسنؤكد توفر الباقة وسعرها قبل تنفيذ أي طلب.",
    },
    accountLabel: { en: "Player ID", ar: "معرّف اللاعب" }, accountPlaceholder: { en: "e.g. 123456789", ar: "مثال: 123456789" },
    accountHint: { en: "Copy the complete numeric Player ID shown on your profile; no fixed length is assumed.", ar: "انسخ معرّف اللاعب الرقمي كاملًا كما يظهر في ملفك الشخصي؛ لا يُفترض طول محدد." },
    server: null,
    packages: [pk("free-fire-100", 100), pk("free-fire-310", 310), pk("free-fire-520", 520), pk("free-fire-1060", 1060), pk("free-fire-2180", 2180), pk("free-fire-5600", 5600)],
  },
  {
    slug: "zenless-zone-zero", name: "Zenless Zone Zero", nameAr: "زينليس زون زيرو", aliases: ["zzz", "zenless", "زنلس زون زيرو"],
    currency: { en: "Monochrome", ar: "مونوكروم" }, category: "rpg", image: "zenless-zone-zero.jpg", featured: false, popular: false,
    tagline: { en: "Monochrome for your next mission in New Eridu.", ar: "مونوكروم لمهمتك التالية في نيو إيريدو." },
    description: {
      en: "Request Monochrome for your Zenless Zone Zero account. Share your UID and server; availability and price are confirmed with you first.",
      ar: "يمكن طلب مونوكروم لحساب Zenless Zone Zero. أرسل UID والسيرفر، وسنؤكد التوفر والسعر معك أولًا.",
    },
    accountLabel: { en: "UID", ar: "رقم UID" }, accountPlaceholder: { en: "Your in-game UID", ar: "رقم UID داخل اللعبة" },
    accountHint: { en: "Copy the complete numeric UID from your profile and select its matching server; no fixed length is assumed.", ar: "انسخ رقم UID كاملًا من ملفك الشخصي واختر السيرفر المطابق؛ لا يُفترض طول محدد." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر" }, options: REGIONS() },
    packages: [pk("zzz-60", 60), pk("zzz-300", 300), pk("zzz-980", 980), pk("zzz-1980", 1980), pk("zzz-3280", 3280), pk("zzz-6480", 6480)],
  },
  {
    slug: "neverness-to-everness", name: "Neverness to Everness", nameAr: "نيفرنس تو إيفرنس", aliases: ["nte", "neverness", "neverness to everness"],
    currency: { en: "Annulith", ar: "أنوليث" }, category: "rpg", image: "neverness-to-everness.jpg", featured: false, popular: false,
    tagline: { en: "Annulith for your next journey through Hethereau.", ar: "أنوليث لرحلتك التالية في هيثيرو." },
    description: {
      en: "Request Annulith for your Neverness to Everness account. Share your UID; package availability and price are confirmed before anything is processed.",
      ar: "يمكن طلب أنوليث لحساب Neverness to Everness. أرسل UID، وسنؤكد توفر الباقة وسعرها قبل تنفيذ أي طلب.",
    },
    accountLabel: { en: "UID", ar: "رقم UID" }, accountPlaceholder: { en: "Your in-game UID", ar: "رقم UID داخل اللعبة" },
    accountHint: { en: "Copy the complete numeric UID from your profile. Server and regional availability are confirmed before fulfillment.", ar: "انسخ رقم UID كاملًا من ملفك الشخصي. يُؤكَّد السيرفر والتوفر حسب المنطقة قبل التنفيذ." },
    server: null,
    note: { en: "UID top-ups and server support depend on region. We confirm the available method before fulfillment.", ar: "يعتمد الشحن عبر UID ودعم السيرفر على المنطقة. نؤكد طريقة التنفيذ المتاحة قبل إتمام الطلب." },
    packages: [pk("nte-60", 60), pk("nte-300", 300), pk("nte-980", 980), pk("nte-1980", 1980), pk("nte-3280", 3280), pk("nte-6480", 6480)],
  },
  {
    slug: "identity-v", name: "Identity V", nameAr: "آيدنتيتي فايف", aliases: ["identity v", "idv", "آيدنتيتي"],
    currency: { en: "Echoes", ar: "أصداء" }, category: "action", image: "identity-v.jpg", featured: false, popular: false,
    tagline: { en: "Echoes for costumes, clues and manor moments.", ar: "أصداء للأزياء والقرائن ولحظات القصر." },
    description: {
      en: "Request Echoes for your Identity V account. Share your in-game ID; availability and price are confirmed with you before anything is processed.",
      ar: "يمكن طلب الأصداء لحساب Identity V. أرسل معرّفك داخل اللعبة، وسنؤكد التوفر والسعر قبل تنفيذ أي طلب.",
    },
    accountLabel: { en: "Game ID", ar: "معرّف اللعبة" }, accountPlaceholder: { en: "Your numeric in-game ID", ar: "المعرّف الرقمي داخل اللعبة" },
    accountHint: { en: "Copy the complete numeric Game ID from your profile. The official top-up route also asks for a server; enter its exact name as shown in your game.", ar: "انسخ معرّف اللعبة الرقمي كاملًا من ملفك الشخصي. تطلب طريقة الشحن الرسمية السيرفر أيضًا؛ أدخل اسمه تمامًا كما يظهر في اللعبة." },
    note: { en: "The official route requires a server, and its available choices may vary. Enter the exact name shown for your account; we confirm compatibility before fulfillment. Entering an ID does not verify the account.", ar: "تتطلب الطريقة الرسمية سيرفرًا، وقد تختلف الخيارات المتاحة. أدخل الاسم المطابق لما يظهر لحسابك؛ نؤكد التوافق قبل التنفيذ. إدخال المعرّف لا يعني التحقق من الحساب." },
    server: { kind: "text", label: { en: "Server", ar: "السيرفر" }, placeholder: { en: "Enter the server name shown in-game", ar: "أدخل اسم السيرفر كما يظهر داخل اللعبة" }, hint: { en: "Copy the exact server name from your account. We confirm whether it is supported.", ar: "انسخ اسم السيرفر كما يظهر في حسابك. نؤكد مدى دعمه." } },
    packages: [pk("identity-v-60", 60), pk("identity-v-185", 185), pk("identity-v-305", 305), pk("identity-v-690", 690), pk("identity-v-2025", 2025), pk("identity-v-3350", 3350)],
  },
  {
    slug: "marvel-rivals", name: "Marvel Rivals", nameAr: "مارفل رايفلز", aliases: ["marvel rivals", "rivals", "مارفل"],
    currency: { en: "Lattice", ar: "لاتيس" }, category: "action", image: "marvel-rivals.jpg", featured: false, popular: false,
    tagline: { en: "Lattice for your favorite heroes and looks.", ar: "لاتيس لأبطالك المفضلين وإطلالاتهم." },
    description: {
      en: "Request Lattice for your Marvel Rivals account. Share your account ID; availability and price are confirmed with you before anything is processed.",
      ar: "يمكن طلب لاتيس لحساب Marvel Rivals. أرسل معرّف الحساب، وسنؤكد التوفر والسعر معك قبل تنفيذ أي طلب.",
    },
    accountLabel: { en: "Player UID", ar: "رقم UID اللاعب" }, accountPlaceholder: { en: "Your in-game UID", ar: "رقم UID داخل اللعبة" },
    accountHint: { en: "Copy the complete UID from your in-game profile exactly. Choose the platform where this account is used; account progress does not transfer between platforms.", ar: "انسخ رقم UID كاملًا كما يظهر في ملفك الشخصي داخل اللعبة. اختر المنصة التي تستخدم عليها هذا الحساب؛ لا ينتقل التقدم بين المنصات." },
    note: { en: "The official GamesClub route displays server 11001. The game has one shared server; platform accounts are separate. We confirm top-up availability before fulfillment, and entering an ID does not verify the account.", ar: "تعرض طريقة GamesClub الرسمية السيرفر 11001. للعبة سيرفر مشترك واحد، لكن حسابات المنصات منفصلة. نؤكد توفر الشحن قبل التنفيذ؛ إدخال المعرّف لا يعني التحقق من الحساب." },
    server: { kind: "select", label: { en: "Server", ar: "السيرفر" }, options: [{ value: "11001", label: { en: "11001", ar: "11001" } }] },
    platform: { kind: "select", label: { en: "Platform", ar: "المنصة" }, options: [
      { value: "Steam", label: { en: "Steam", ar: "Steam" } },
      { value: "PlayStation", label: { en: "PlayStation", ar: "PlayStation" } },
      { value: "Xbox", label: { en: "Xbox", ar: "Xbox" } },
      { value: "Epic Store", label: { en: "Epic Store", ar: "Epic Store" } },
      { value: "Loading Bay", label: { en: "Loading Bay (NetEase)", ar: "Loading Bay (NetEase)" } },
    ] },
    packages: [pk("marvel-rivals-100", 100), pk("marvel-rivals-500", 500), pk("marvel-rivals-1000", 1000), pk("marvel-rivals-2180", 2180), pk("marvel-rivals-5680", 5680)],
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
