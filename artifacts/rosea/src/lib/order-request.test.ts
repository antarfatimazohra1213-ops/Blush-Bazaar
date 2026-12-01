import assert from "node:assert/strict";
import test from "node:test";
import { buildFacebookMessengerUrl } from "./order-request";

test("Facebook Messenger link prefills the localized message", () => {
  const message = "مرحبًا Celestia — UID: 712345678 & Server: Europe";
  const result = buildFacebookMessengerUrl(message, "https://m.me/61596682757767");
  assert.ok(result);

  const url = new URL(result);
  assert.equal(url.hostname, "m.me");
  assert.equal(url.searchParams.get("text"), message);
});

test("Facebook Messenger prefill rejects non-Messenger destinations", () => {
  assert.equal(buildFacebookMessengerUrl("message", "https://www.facebook.com/"), null);
  assert.equal(buildFacebookMessengerUrl("message", null), null);
});
