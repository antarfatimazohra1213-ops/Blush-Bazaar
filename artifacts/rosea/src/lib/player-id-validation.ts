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
    pattern: /^\d{9}$/,
    format: { en: "9 digits", ar: "9 أرقام" },
    inputMode: "numeric",
  },
  "mobile-legends": {
    pattern: /^\d{8,12}$/,
    format: { en: "8–12 digits", ar: "8–12 رقمًا" },
    inputMode: "numeric",
  },
  "honkai-star-rail": {
    pattern: /^\d{9}$/,
    format: { en: "9 digits", ar: "9 أرقام" },
    inputMode: "numeric",
  },
  roblox: {
    pattern: /^(?=.{3,20}$)(?=.*[A-Za-z0-9])[A-Za-z0-9_]+$/,
    format: {
      en: "3–20 letters, numbers or underscores; no spaces",
      ar: "من 3 إلى 20 حرفًا أو رقمًا أو شرطة سفلية، بلا مسافات",
    },
    inputMode: "text",
  },
  "love-and-deepspace": {
    pattern: /^\d{8,12}$/,
    format: { en: "8–12 digits", ar: "8–12 رقمًا" },
    inputMode: "numeric",
  },
  "pubg-mobile": {
    pattern: /^\d{8,12}$/,
    format: { en: "8–12 digits", ar: "8–12 رقمًا" },
    inputMode: "numeric",
  },
  "wuthering-waves": {
    pattern: /^\d{9}$/,
    format: { en: "9 digits", ar: "9 أرقام" },
    inputMode: "numeric",
  },
  "free-fire": {
    pattern: /^\d{8,12}$/,
    format: { en: "8–12 digits", ar: "8–12 رقمًا" },
    inputMode: "numeric",
  },
  "zenless-zone-zero": {
    pattern: /^\d{8,10}$/,
    format: { en: "8–10 digits", ar: "8–10 أرقام" },
    inputMode: "numeric",
  },
  "neverness-to-everness": {
    pattern: /^\d{8,12}$/,
    format: { en: "8–12 digits", ar: "8–12 رقمًا" },
    inputMode: "numeric",
  },
  "identity-v": {
    pattern: /^\d{8,12}$/,
    format: { en: "8–12 digits", ar: "8–12 رقمًا" },
    inputMode: "numeric",
  },
  "marvel-rivals": {
    pattern: /^[A-Za-z0-9_-]{6,32}$/,
    format: {
      en: "6–32 letters, numbers, hyphens or underscores",
      ar: "من 6 إلى 32 حرفًا أو رقمًا أو شرطة أو شرطة سفلية",
    },
    inputMode: "text",
  },
};

const TEXT_SERVER_RULES: Record<string, TextServerRule> = {
  "mobile-legends": {
    pattern: /^\d{3,6}$/,
    format: { en: "3–6 digits", ar: "3–6 أرقام" },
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
