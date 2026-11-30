import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import test from "node:test";
import { CreateCustomerOrderBody } from "@workspace/api-zod";
import { createRequireStoreAdmin } from "../middlewares/storeAdmin";
import { createApiRouter } from "./index";

function createAdminGuard() {
  return createRequireStoreAdmin({
    getUserId: (req) => req.get("x-test-user"),
    getAdminEmail: () => "admin@example.test",
    getClient: () => ({
      users: {
        async getUser(userId) {
          const addressId = `${userId}-primary`;
          return {
            primaryEmailAddressId: addressId,
            emailAddresses: [{
              id: addressId,
              emailAddress: userId === "authorized-admin" ? "admin@example.test" : "customer@example.test",
              verification: { status: "verified" },
            }],
          };
        },
      },
    }),
    getBoundAdminUserId: async () => "authorized-admin",
  });
}

test("order administration is protected by the bound administrator check", async (t) => {
  const app = express();
  app.use(express.json());
  app.use(createApiRouter(createAdminGuard()));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const protectedUrls = [
    `http://127.0.0.1:${address.port}/admin/orders`,
    `http://127.0.0.1:${address.port}/admin/orders/summary`,
  ];
  for (const url of protectedUrls) {
    const anonymous = await fetch(url, { headers: { connection: "close" } });
    assert.equal(anonymous.status, 401);

    const customer = await fetch(url, {
      headers: { "x-test-user": "customer", connection: "close" },
    });
    assert.equal(customer.status, 403);
  }

  const admin = await fetch(`${protectedUrls[0]}?page=0`, {
    headers: { "x-test-user": "authorized-admin", connection: "close" },
  });
  assert.equal(admin.status, 400, "the verified, bound administrator passes the guard before query validation");
});

test("order tracking hides unknown orders when no private token is provided", async (t) => {
  const app = express();
  app.use(createApiRouter(createAdminGuard()));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const response = await fetch(`http://127.0.0.1:${address.port}/orders/CEL-ABCDEF123456/status`, {
    headers: { connection: "close" },
  });

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "order_not_found" });
});

test("order status changes are administrator-only", async (t) => {
  const app = express();
  app.use(express.json());
  app.use(createApiRouter(createAdminGuard()));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin/orders/00000000-0000-4000-8000-000000000001`;
  const init = {
    method: "PATCH",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ status: "accepted" }),
  };

  const anonymous = await fetch(url, init);
  assert.equal(anonymous.status, 401);

  const customer = await fetch(url, {
    ...init,
    headers: { ...init.headers, "x-test-user": "customer" },
  });
  assert.equal(customer.status, 403);
});

test("customer order creation rejects cross-origin requests and inconsistent totals", async (t) => {
  const app = express();
  app.use(express.json());
  app.use(createApiRouter(createAdminGuard()));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/orders`;

  const crossOrigin = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://attacker.example",
      connection: "close",
    },
    body: JSON.stringify({}),
  });
  assert.equal(crossOrigin.status, 403);

  const inconsistent = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({
      customerName: "Customer",
      customerPhone: "0551234567",
      items: [{
        gameSlug: "genshin-impact",
        gameName: "Genshin Impact",
        itemLabel: "Blessing",
        quantity: 1,
        playerId: "123456789",
        server: "Europe",
        platform: null,
        unitDzd: 1000,
        lineTotalDzd: 1000,
      }],
      knownSubtotalDzd: 1000,
      requestedTotalDzd: 900,
      unpricedCount: 0,
      paymentMethod: "ccp",
      note: "",
      website: "",
    }),
  });
  assert.equal(inconsistent.status, 400);
});

test("customer order contract accepts an empty optional phone number", () => {
  const parsed = CreateCustomerOrderBody.safeParse({
    customerName: "Customer",
    customerPhone: "",
    items: [{
      gameSlug: "genshin-impact",
      gameName: "Genshin Impact",
      itemLabel: "Blessing",
      quantity: 1,
      playerId: "712345678",
      server: "Europe",
      platform: null,
      unitDzd: 1000,
      lineTotalDzd: 1000,
    }],
    knownSubtotalDzd: 1000,
    requestedTotalDzd: 1000,
    unpricedCount: 0,
    paymentMethod: "baridimob",
    note: "",
    website: "",
  });
  assert.equal(parsed.success, true);

  const missingPaymentMethod = CreateCustomerOrderBody.safeParse({
    customerName: "Customer",
    customerPhone: "",
    items: [{
      gameSlug: "genshin-impact",
      gameName: "Genshin Impact",
      itemLabel: "Blessing",
      quantity: 1,
      playerId: "712345678",
      server: "Europe",
      platform: null,
      unitDzd: 1000,
      lineTotalDzd: 1000,
    }],
    knownSubtotalDzd: 1000,
    requestedTotalDzd: 1000,
    unpricedCount: 0,
    note: "",
    website: "",
  });
  assert.equal(missingPaymentMethod.success, false);
});
