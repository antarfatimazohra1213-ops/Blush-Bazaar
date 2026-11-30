import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type RequestHandler } from "express";
import test from "node:test";
import { createApiRouter } from "./index";

test("saved customer orders expose private details and the full admin workflow", {
  skip: !process.env.DATABASE_URL || !process.env.SESSION_SECRET,
}, async (t) => {
  const [{ db }, { customerOrders }, { eq }] = await Promise.all([
    import("@workspace/db"),
    import("@workspace/db/schema"),
    import("drizzle-orm"),
  ]);
  const adminGuard: RequestHandler = (_req, res, next) => {
    res.locals.storeAdminUserId = "celestia-order-integration-test";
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
  let createdReference = "";

  t.after(async () => {
    if (createdReference) {
      await db.delete(customerOrders).where(eq(customerOrders.reference, createdReference));
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const createResponse = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({
      customerName: "Customer",
      customerPhone: "",
      items: [{
        gameSlug: "genshin-impact",
        gameName: "Genshin Impact",
        itemLabel: "Blessing",
        quantity: 2,
        playerId: "712345678",
        server: "Europe",
        platform: null,
        unitDzd: 1000,
        lineTotalDzd: 2000,
      }],
      knownSubtotalDzd: 2000,
      requestedTotalDzd: 2000,
      unpricedCount: 0,
      paymentMethod: "binance",
      note: "",
      website: "",
    }),
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json() as {
    id: string;
    reference: string;
    status: string;
    trackingToken: string;
  };
  createdReference = created.reference;
  assert.match(created.reference, /^CEL-[A-F0-9]{20}$/);
  assert.equal(created.status, "pending");
  assert.ok(created.trackingToken.length >= 40);

  const statusUrl = `${baseUrl}/orders/${created.reference}/status`;
  const privateHeaders = { "X-Order-Access-Token": created.trackingToken, connection: "close" };
  const privateStatus = await fetch(statusUrl, { headers: privateHeaders });
  assert.equal(privateStatus.status, 200);
  const pending = await privateStatus.json() as {
    reference: string;
    status: string;
    createdAt: string;
    items: Array<{ playerId: string; quantity: number; unitDzd: number | null }>;
    paymentMethod: string | null;
    requestedTotalDzd: number | null;
    statusHistory: Array<{ status: string; changedAt: string }>;
  };
  assert.equal(pending.reference, created.reference);
  assert.equal(pending.items[0]?.playerId, "712345678");
  assert.equal(pending.items[0]?.quantity, 2);
  assert.equal(pending.items[0]?.unitDzd, 1000);
  assert.equal(pending.requestedTotalDzd, 2000);
  assert.equal(pending.paymentMethod, "binance");
  assert.deepEqual(pending.statusHistory.map((event) => event.status), ["pending"]);

  const wrongToken = await fetch(statusUrl, {
    headers: { "X-Order-Access-Token": "B".repeat(created.trackingToken.length), connection: "close" },
  });
  assert.equal(wrongToken.status, 404);

  const adminHeaders = { "content-type": "application/json", connection: "close" };
  const prematureProcessing = await fetch(`${baseUrl}/admin/orders/${created.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ status: "processing" }),
  });
  assert.equal(prematureProcessing.status, 409);

  for (const status of ["accepted", "processing", "completed"]) {
    const response = await fetch(`${baseUrl}/admin/orders/${created.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ status }),
    });
    assert.equal(response.status, 200);
    const result = await response.json() as { order: { status: string; statusHistory: Array<{ status: string }> } };
    assert.equal(result.order.status, status);
  }

  const updated = await fetch(statusUrl, { headers: privateHeaders });
  assert.equal(updated.status, 200);
  const completed = await updated.json() as { status: string; statusHistory: Array<{ status: string }> };
  assert.equal(completed.status, "completed");
  assert.deepEqual(completed.statusHistory.map((event) => event.status), [
    "pending",
    "accepted",
    "processing",
    "completed",
  ]);

  const adminSearch = await fetch(`${baseUrl}/admin/orders?search=${created.reference}`, {
    headers: { connection: "close" },
  });
  assert.equal(adminSearch.status, 200);
  const searchResults = await adminSearch.json() as { orders: Array<{ reference: string; status: string; paymentMethod: string | null }> };
  assert.equal(searchResults.orders.length, 1);
  assert.equal(searchResults.orders[0]?.reference, created.reference);
  assert.equal(searchResults.orders[0]?.status, "completed");
  assert.equal(searchResults.orders[0]?.paymentMethod, "binance");

  const adminList = await fetch(`${baseUrl}/admin/orders?page=1`, {
    headers: { connection: "close" },
  });
  assert.equal(adminList.status, 200, "the full admin response remains valid for legacy orders without a payment method");
  const allOrders = await adminList.json() as { orders: Array<{ reference: string; paymentMethod: string | null }> };
  assert.ok(allOrders.orders.some((order) => order.reference === created.reference && order.paymentMethod === "binance"));
});
