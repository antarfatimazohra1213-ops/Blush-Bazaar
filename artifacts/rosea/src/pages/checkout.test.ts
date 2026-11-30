import assert from "node:assert/strict";
import test from "node:test";
import { GAMES } from "@/data/catalog";
import { ar, en } from "@/lib/dict";
import { normalizeDzPhone } from "@/lib/format";
import { isPlayerIdValid } from "@/lib/player-id-validation";
import type { Lang } from "@/lib/i18n";
import type { ResolvedLine } from "@/lib/cart";
import { buildMessage, submitCheckout } from "./checkout";

const game = GAMES.find((candidate) => candidate.slug === "genshin-impact");
assert.ok(game, "Genshin Impact must exist in the catalog");
const pkg = game.packages[0];
assert.ok(pkg, "Genshin Impact must have a package");

const lines: ResolvedLine[] = [{
  key: `${game.slug}::${pkg.id}`,
  game,
  pkg,
  qty: 1,
  unit: null,
  lineTotal: null,
}];
const account = { name: "Test Player", phone: "0551 23 45 67", note: "" };
const totals = { known: 0, unpriced: 1, total: null };
const checkoutAcct = (id = "712345678") => ({
  [lines[0]!.key]: { id, server: "Europe", platform: "" },
});

const digitCases = [
  { name: "Arabic-Indic", input: "٧١٢٣٤٥٦٧٨" },
  { name: "Eastern Arabic-Indic", input: "۷۱۲۳۴۵۶۷۸" },
];

for (const { name, input } of digitCases) {
  test(`checkout WhatsApp message normalizes ${name} player IDs`, () => {
    assert.equal(isPlayerIdValid(game.slug, input), true);

    const message = buildMessage(
      lines,
      account,
      { [lines[0]!.key]: { id: input, server: "Europe", platform: "" } },
      totals,
      en,
      "en" satisfies Lang,
    );

    assert.match(message, /1\. Genshin Impact/);
    assert.match(message, /UID: 712345678/);
    assert.match(message, /Server: Europe/);
    assert.doesNotMatch(message, /[٠-٩۰-۹]/);
  });
}

const phoneDigitCases = [
  { name: "Arabic-Indic", input: "٠٥٥١٢٣٤٥٦٧" },
  { name: "Eastern Arabic-Indic", input: "۰۵۵۱۲۳۴۵۶۷" },
];
const languageCases = [
  { name: "English", lang: "en" as const, dictionary: en },
  { name: "Arabic", lang: "ar" as const, dictionary: ar },
];

for (const { name, input } of phoneDigitCases) {
  for (const { name: language, lang, dictionary } of languageCases) {
    test(`checkout accepts ${name} phone numbers in ${language} and prepares an ASCII WhatsApp number`, () => {
      assert.equal(normalizeDzPhone(input), "0551234567");

      const openedUrls: string[] = [];
      const result = submitCheckout(
        { ...account, phone: input },
        lines,
        checkoutAcct(),
        totals,
        dictionary,
        lang,
        (url) => openedUrls.push(url),
      );

      assert.deepEqual(result.errors, {});
      assert.ok(result.message?.includes(`${dictionary.checkout.msg.phone}: 0551234567`));
      assert.equal(new URL(openedUrls[0]!).searchParams.get("text"), result.message);
      assert.doesNotMatch(result.message ?? "", /[٠-٩۰-۹]/);
    });
  }
}

const secretCases = [
  { field: "id", input: "password: hunter2", language: "en", dictionary: en },
  { field: "id", input: "OTP: 123456", language: "en", dictionary: en },
  { field: "id", input: "كلمة المرور: secret", language: "ar", dictionary: ar },
  { field: "id", input: "رمز التحقق: 123456", language: "ar", dictionary: ar },
  { field: "note", input: "passcode: 1234", language: "en", dictionary: en },
  { field: "note", input: "token: abc123", language: "en", dictionary: en },
  { field: "note", input: "mot de passe: secret", language: "en", dictionary: en },
  { field: "note", input: "رمز التحقق: 123456", language: "ar", dictionary: ar },
] as const;

for (const { field, input, language, dictionary } of secretCases) {
  test(`checkout blocks secret-like ${field} text (${language}: ${input.split(":")[0]}) before opening WhatsApp`, () => {
    const openedUrls: string[] = [];
    const fields = {
      ...account,
      ...(field === "note" ? { note: input } : {}),
    };
    const result = submitCheckout(
      fields,
      lines,
      checkoutAcct(field === "id" ? input : undefined),
      totals,
      dictionary,
      language satisfies Lang,
      (url) => openedUrls.push(url),
    );

    assert.ok(result.errors[field === "id" ? "id-0" : "note"]);
    assert.equal(result.message, undefined);
    assert.deepEqual(openedUrls, []);
  });
}

test("checkout opens WhatsApp for valid account details", () => {
  const openedUrls: string[] = [];
  const result = submitCheckout(
    account,
    lines,
    checkoutAcct(),
    totals,
    en,
    "en",
    (url) => openedUrls.push(url),
  );

  assert.deepEqual(result.errors, {});
  assert.ok(result.message);
  assert.equal(openedUrls.length, 1);
  assert.match(openedUrls[0]!, /^https:\/\/wa\.me\//);
});
