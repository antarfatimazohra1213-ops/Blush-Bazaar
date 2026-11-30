import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionOrderStatus } from "./orders";

test("admin order workflow permits every status change including reopening rejected and completed orders", () => {
  const statuses = ["pending", "accepted", "rejected", "processing", "completed"] as const;
  for (const current of statuses) {
    for (const next of statuses) {
      assert.equal(canTransitionOrderStatus(current, next), true, `${current} -> ${next}`);
    }
  }
});
