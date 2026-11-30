import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionOrderStatus } from "./orders";

test("order workflow permits only the requested forward transitions", () => {
  assert.equal(canTransitionOrderStatus("pending", "accepted"), true);
  assert.equal(canTransitionOrderStatus("pending", "rejected"), true);
  assert.equal(canTransitionOrderStatus("accepted", "processing"), true);
  assert.equal(canTransitionOrderStatus("processing", "completed"), true);

  assert.equal(canTransitionOrderStatus("pending", "processing"), false);
  assert.equal(canTransitionOrderStatus("accepted", "completed"), false);
  assert.equal(canTransitionOrderStatus("completed", "pending"), false);
  assert.equal(canTransitionOrderStatus("rejected", "accepted"), false);
});
