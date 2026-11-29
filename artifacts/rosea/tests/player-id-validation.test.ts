import { describe, expect, it } from "vitest";
import {
  getPlayerIdRule,
  getTextServerRule,
  isPlayerIdValid,
  isServerValueValid,
  normalizePlayerId,
} from "../src/lib/player-id-validation";

describe("game-specific player ID formats", () => {
  it.each([
    ["genshin-impact", "71234567890", "71abc"],
    ["mobile-legends", "123456789", "1234-56789"],
    ["honkai-star-rail", "801234567", "801 234567"],
    ["roblox", "Star_player9", "star__player"],
    ["love-and-deepspace", "123456789", "player123"],
    ["pubg-mobile", "5123456789", "512345678x"],
    ["wuthering-waves", "900123456", "900.123456"],
    ["free-fire", "123456789", "x12345678"],
    ["zenless-zone-zero", "123456789", "UID123"],
    ["neverness-to-everness", "123456789", "-123456789"],
    ["identity-v", "123456789", "123456789x"],
    ["marvel-rivals", "PC:Player-42#abc", "Player UID"],
  ])("%s accepts %s and rejects %s", (slug, accepted, rejected) => {
    expect(isPlayerIdValid(slug, accepted)).toBe(true);
    expect(isPlayerIdValid(slug, rejected)).toBe(false);
  });

  it("normalizes Arabic-Indic and Eastern Arabic-Indic digits", () => {
    expect(normalizePlayerId("genshin-impact", " ١٢٣٤٥٦ ")).toBe("123456");
    expect(normalizePlayerId("genshin-impact", " ۱۲۳۴۵۶ ")).toBe("123456");
    expect(isPlayerIdValid("genshin-impact", "١٢٣٤٥٦")).toBe(true);
    expect(isPlayerIdValid("genshin-impact", "۱۲۳۴۵۶")).toBe(true);
  });

  it("keeps Roblox username boundaries and character rules", () => {
    expect(isPlayerIdValid("roblox", "abc")).toBe(true);
    expect(isPlayerIdValid("roblox", "abcdefghijklmnopqrstu")).toBe(false);
    expect(isPlayerIdValid("roblox", "_abc")).toBe(false);
    expect(isPlayerIdValid("roblox", "abc_")).toBe(false);
    expect(isPlayerIdValid("roblox", "two words")).toBe(false);
  });

  it("rejects blank and whitespace-only IDs for every game", () => {
    const slugs = [
      "genshin-impact",
      "mobile-legends",
      "honkai-star-rail",
      "roblox",
      "love-and-deepspace",
      "pubg-mobile",
      "wuthering-waves",
      "free-fire",
      "zenless-zone-zero",
      "neverness-to-everness",
      "identity-v",
      "marvel-rivals",
    ];
    for (const slug of slugs) {
      expect(isPlayerIdValid(slug, ""), slug).toBe(false);
      expect(isPlayerIdValid(slug, "   "), slug).toBe(false);
    }
  });

  it("throws for a game missing an explicit rule", () => {
    expect(() => getPlayerIdRule("unknown-game")).toThrow(/Missing Player ID format rule/);
  });
});

describe("text server format rules", () => {
  it("checks Mobile Legends Zone IDs as digits and normalizes Arabic-Indic digits", () => {
    const server = { kind: "text" } as const;
    expect(getTextServerRule("mobile-legends").pattern.test("2041")).toBe(true);
    expect(isServerValueValid("mobile-legends", server, "٢٠٤١")).toBe(true);
    expect(isServerValueValid("mobile-legends", server, "20A1")).toBe(false);
    expect(isServerValueValid("mobile-legends", server, " ")).toBe(false);
  });

  it("accepts documented Love and Deepspace region characters only", () => {
    const server = { kind: "text" } as const;
    expect(isServerValueValid("love-and-deepspace", server, "Global / Asia-2")).toBe(true);
    expect(isServerValueValid("love-and-deepspace", server, "A")).toBe(false);
    expect(isServerValueValid("love-and-deepspace", server, "Asia!")).toBe(false);
  });
});
