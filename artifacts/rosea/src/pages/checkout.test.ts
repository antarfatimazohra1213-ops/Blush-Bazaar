import assert from "node:assert/strict";
import test from "node:test";
import { GAMES } from "@/data/catalog";
import { en } from "@/lib/dict";
import { isPlayerIdValid } from "@/lib/player-id-validation";
import type { Lang } from "@/lib/i18n";
import type { ResolvedLine } from "@/lib/cart";
import { buildMessage } from "./checkout";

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
