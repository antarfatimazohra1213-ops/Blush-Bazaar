import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import express, { type RequestHandler } from "express";
import test from "node:test";
import { createApiRouter } from "./index";

test("public reviews show only approved reviews and include a review after approval", {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const [{ db }, { customerReviews }, { eq }] = await Promise.all([
    import("@workspace/db"),
    import("@workspace/db/schema"),
    import("drizzle-orm"),
  ]);
  const adminGuard: RequestHandler = (_req, res, next) => {
    res.locals.storeAdminUserId = "celestia-review-integration-test";
    next();
  };
  const app = express();
  app.use(express.json());
  app.use(createApiRouter(adminGuard));
  const server = app.listen(0);
  await once(server, "listening");

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const suffix = randomBytes(8).toString("hex");
  const inserted = await db.insert(customerReviews).values([
    {
      rating: 5,
      comment: `Pending review ${suffix}`,
      name: "Pending test reviewer",
      clientHash: randomBytes(32).toString("hex"),
      duplicateHash: randomBytes(32).toString("hex"),
      status: "pending",
    },
    {
      rating: 5,
      comment: `Approved review ${suffix}`,
      name: "Approved test reviewer",
      clientHash: randomBytes(32).toString("hex"),
      duplicateHash: randomBytes(32).toString("hex"),
      status: "approved",
    },
    {
      rating: 1,
      comment: `Rejected review ${suffix}`,
      name: "Rejected test reviewer",
      clientHash: randomBytes(32).toString("hex"),
      duplicateHash: randomBytes(32).toString("hex"),
      status: "rejected",
    },
  ]).returning({ id: customerReviews.id });
  const [pending, approved, rejected] = inserted;
  assert.ok(pending && approved && rejected);

  t.after(async () => {
    await db.delete(customerReviews).where(eq(customerReviews.id, pending.id));
    await db.delete(customerReviews).where(eq(customerReviews.id, approved.id));
    await db.delete(customerReviews).where(eq(customerReviews.id, rejected.id));
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const firstResponse = await fetch(`${baseUrl}/reviews`, { headers: { connection: "close" } });
  assert.equal(firstResponse.status, 200);
  assert.match(firstResponse.headers.get("cache-control") ?? "", /no-store/);
  const firstData = await firstResponse.json() as { reviews: Array<{ id: string }> };
  const firstIds = firstData.reviews.map((review) => review.id);
  assert.ok(firstIds.includes(approved.id));
  assert.ok(!firstIds.includes(pending.id));
  assert.ok(!firstIds.includes(rejected.id));

  const approveResponse = await fetch(`${baseUrl}/admin/reviews/${pending.id}/approve`, {
    method: "POST",
    headers: { connection: "close" },
  });
  assert.equal(approveResponse.status, 200);

  const afterApprovalResponse = await fetch(`${baseUrl}/reviews`, { headers: { connection: "close" } });
  assert.equal(afterApprovalResponse.status, 200);
  const afterApprovalData = await afterApprovalResponse.json() as { reviews: Array<{ id: string }> };
  assert.ok(afterApprovalData.reviews.some((review) => review.id === pending.id));
});
