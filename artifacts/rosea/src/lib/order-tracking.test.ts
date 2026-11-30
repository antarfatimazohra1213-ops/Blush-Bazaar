import assert from "node:assert/strict";
import test from "node:test";
import {
  readSavedOrderTrackingLinks,
  removeSavedOrderTrackingLink,
  saveOrderTrackingLink,
} from "./order-tracking";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
  };
}

test("private tracking links persist and can be listed after a reload", () => {
  const storage = createStorage();
  const saved = saveOrderTrackingLink(
    "CEL-0123456789ABCDEF",
    "A".repeat(43),
    storage,
  );

  assert.equal(saved.length, 1);
  assert.equal(readSavedOrderTrackingLinks(storage)[0]?.reference, "CEL-0123456789ABCDEF");
  assert.equal(readSavedOrderTrackingLinks(storage)[0]?.token, "A".repeat(43));
});

test("tracking storage rejects malformed credentials and supports removing a saved link", () => {
  const storage = createStorage();
  assert.deepEqual(saveOrderTrackingLink("CEL-INVALID", "short", storage), []);

  saveOrderTrackingLink("CEL-0123456789ABCDEF", "A".repeat(43), storage);
  assert.deepEqual(removeSavedOrderTrackingLink("CEL-0123456789ABCDEF", storage), []);
});
