import type { L } from "@/lib/i18n";

type InputMode = "numeric" | "text";

export type PlayerIdRule = {
  pattern: RegExp;
  format: L;
  inputMode: InputMode;
};

type ServerField =
  | { kind: "select"; options: { value: string }[] }
  | { kind: "text" }
  | null;

type TextServerRule = {
  pattern: RegExp;
  format: L;
  inputMode: InputMode;
};

const PLAYER_ID_RULES: Record<string, PlayerIdRule> = {
  "genshin-impact": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete UID shown in-game (no length limit is assumed)",
      ar: "أرقام فقط؛ انسخ رقم UID كاملًا كما يظهر داخل اللعبة (لا يُفترض طول محدد)",
    },
    inputMode: "numeric",
  },
  "mobile-legends": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; enter the User ID before the brackets, not the Zone ID",
      ar: "أرقام فقط؛ أدخل معرّف المستخدم قبل القوسين، وليس رقم المنطقة",
    },
    inputMode: "numeric",
  },
  "honkai-star-rail": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete UID shown in-game (no length limit is assumed)",
      ar: "أرقام فقط؛ انسخ رقم UID كاملًا كما يظهر داخل اللعبة (لا يُفترض طول محدد)",
    },
    inputMode: "numeric",
  },
  roblox: {
    pattern: /^(?=.{3,20}$)[A-Za-z0-9]+(?:_[A-Za-z0-9]+)?$/,
    format: {
      en: "username: 3–20 English letters or numbers, with at most one underscore (not at either end); no spaces",
      ar: "اسم المستخدم: من 3 إلى 20 حرفًا إنجليزيًا أو رقمًا، مع شرطة سفلية واحدة كحد أقصى (ليست في البداية أو النهاية)، بلا مسافات",
    },
    inputMode: "text",
  },
  "love-and-deepspace": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; enter the complete in-game Player/User ID (region support is confirmed separately)",
      ar: "أرقام فقط؛ أدخل معرّف اللاعب/المستخدم كاملًا كما يظهر داخل اللعبة (يُؤكَّد دعم المنطقة بشكل منفصل)",
    },
    inputMode: "numeric",
  },
  "pubg-mobile": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete Character ID shown in-game",
      ar: "أرقام فقط؛ انسخ معرّف الشخصية كاملًا كما يظهر داخل اللعبة",
    },
    inputMode: "numeric",
  },
  "wuthering-waves": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete UID and choose its matching server",
      ar: "أرقام فقط؛ انسخ رقم UID كاملًا واختر السيرفر المطابق له",
    },
    inputMode: "numeric",
  },
  "free-fire": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete Player ID shown on your profile",
      ar: "أرقام فقط؛ انسخ معرّف اللاعب كاملًا كما يظهر في ملفك الشخصي",
    },
    inputMode: "numeric",
  },
  "zenless-zone-zero": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete UID and choose its matching server",
      ar: "أرقام فقط؛ انسخ رقم UID كاملًا واختر السيرفر المطابق له",
    },
    inputMode: "numeric",
  },
  "neverness-to-everness": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete UID (server and regional availability are confirmed separately)",
      ar: "أرقام فقط؛ انسخ رقم UID كاملًا (يُؤكَّد السيرفر والتوفر حسب المنطقة بشكل منفصل)",
    },
    inputMode: "numeric",
  },
  "identity-v": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; copy the complete in-game ID (server is confirmed separately)",
      ar: "أرقام فقط؛ انسخ المعرّف كاملًا كما يظهر داخل اللعبة (يُؤكَّد السيرفر بشكل منفصل)",
    },
    inputMode: "numeric",
  },
  "marvel-rivals": {
    pattern: /^\S+$/,
    format: {
      en: "copy the complete in-game UID exactly; no character set or length is assumed",
      ar: "انسخ رقم UID كاملًا كما يظهر داخل اللعبة؛ لا يُفترض نوع أحرف أو طول محدد",
    },
    inputMode: "text",
  },
};

const TEXT_SERVER_RULES: Record<string, TextServerRule> = {
  "mobile-legends": {
    pattern: /^\d+$/,
    format: {
      en: "digits only; enter the Zone ID shown in brackets beside your User ID",
      ar: "أرقام فقط؛ أدخل رقم المنطقة الظاهر بين القوسين بجانب معرّف المستخدم",
    },
    inputMode: "numeric",
  },
  "love-and-deepspace": {
    pattern: /^[A-Za-z0-9][A-Za-z0-9 ,/-]{1,39}$/,
    format: {
      en: "2–40 letters, numbers, spaces or , / -",
      ar: "من 2 إلى 40 حرفًا أو رقمًا أو مسافة أو , / -",
    },
    inputMode: "text",
  },
  "identity-v": {
    pattern: /^[\s\S]+$/,
    format: {
      en: "enter the server name exactly as shown in your game; compatibility is confirmed separately",
      ar: "أدخل اسم السيرفر تمامًا كما يظهر في اللعبة؛ يُؤكَّد التوافق بشكل منفصل",
    },
    inputMode: "text",
  },
};

export function getPlayerIdRule(gameSlug: string): PlayerIdRule {
  const rule = PLAYER_ID_RULES[gameSlug];
  if (!rule) throw new Error(`Missing Player ID format rule for game "${gameSlug}".`);
  return rule;
}

export function normalizeIdDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

export function normalizePlayerId(gameSlug: string, value: string): string {
  getPlayerIdRule(gameSlug);
  return normalizeIdDigits(value.trim());
}

export function isPlayerIdValid(gameSlug: string, value: string): boolean {
  const rule = getPlayerIdRule(gameSlug);
  return rule.pattern.test(normalizePlayerId(gameSlug, value));
}

export function getTextServerRule(gameSlug: string): TextServerRule {
  const rule = TEXT_SERVER_RULES[gameSlug];
  if (!rule) throw new Error(`Missing text server format rule for game "${gameSlug}".`);
  return rule;
}

export function isServerValueValid(gameSlug: string, server: ServerField, value: string): boolean {
  if (!server || !value.trim()) return false;
  if (server.kind === "select") return server.options.some((option) => option.value === value);
  return getTextServerRule(gameSlug).pattern.test(normalizeIdDigits(value.trim()));
}

export function normalizeServerValue(gameSlug: string, server: ServerField, value: string): string {
  if (server?.kind === "text" && gameSlug === "mobile-legends") {
    return normalizeIdDigits(value.trim());
  }
  return value.trim();
}
