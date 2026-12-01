import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import test from "node:test";
import { CreateCustomerOrderBody } from "@workspace/api-zod";
import { createRequireStoreAdmin, STORE_ADMIN_EMAILS } from "../middlewares/storeAdmin";
import { createApiRouter } from "./index";
import { isPaymentProofContentValid } from "./orders";

function createAdminGuard() {
  return createRequireStoreAdmin({
    getUserId: (req) => req.get("x-test-user"),
    getClient: () => ({
      users: {
        async getUser(userId) {
          const addressId = `${userId}-primary`;
          const emailAddress = userId === "authorized-admin"
            ? "antar.fatima.zohra1213@gmail.com"
            : userId === "second-admin" || userId === "unverified-second-admin"
              ? "celestia.crystals00@gmail.com"
              : userId === "unlisted-admin"
                ? "unlisted-admin@example.test"
                : "customer@example.test";
          return {
            primaryEmailAddressId: addressId,
            emailAddresses: [{
              id: addressId,
              emailAddress,
              verification: { status: userId === "unverified-second-admin" ? "unverified" : "verified" },
            }],
          };
        },
      },
    }),
    getBoundAdminUserId: async () => "authorized-admin",
  });
}

test("both verified allowlisted administrators pass while other accounts are rejected", async (t) => {
  assert.deepEqual(STORE_ADMIN_EMAILS, [
    "antar.fatima.zohra1213@gmail.com",
    "celestia.crystals00@gmail.com",
  ]);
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
    `http://127.0.0.1:${address.port}/admin/order-email-settings`,
    `http://127.0.0.1:${address.port}/admin/order-payment-methods`,
    `http://127.0.0.1:${address.port}/admin/order-notifications`,
    `http://127.0.0.1:${address.port}/admin/orders/00000000-0000-4000-8000-000000000001/payment-proof`,
    `http://127.0.0.1:${address.port}/admin/orders/00000000-0000-4000-8000-000000000001/email/retry`,
  ];
  for (const url of protectedUrls) {
    const anonymous = await fetch(url, { headers: { connection: "close" } });
    assert.equal(anonymous.status, 401);

    const customer = await fetch(url, {
      headers: { "x-test-user": "customer", connection: "close" },
    });
    assert.equal(customer.status, 403);
  }

  const protectedSettingsUpdate = `http://127.0.0.1:${address.port}/admin/order-payment-methods/ccp`;
  const updateInit = {
    method: "PUT",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ accountDetails: "not a real account", instructions: "" }),
  };
  assert.equal((await fetch(protectedSettingsUpdate, updateInit)).status, 401);
  assert.equal((await fetch(protectedSettingsUpdate, {
    ...updateInit,
    headers: { ...updateInit.headers, "x-test-user": "customer" },
  })).status, 403);

  const admin = await fetch(`${protectedUrls[0]}?page=0`, {
    headers: { "x-test-user": "authorized-admin", connection: "close" },
  });
  assert.equal(admin.status, 400, "the verified primary administrator passes the guard before query validation");

  const secondAdmin = await fetch(`${protectedUrls[0]}?page=0`, {
    headers: { "x-test-user": "second-admin", connection: "close" },
  });
  assert.equal(secondAdmin.status, 400, "the verified second administrator passes the same backend guard");

  const unlistedAdmin = await fetch(protectedUrls[0], {
    headers: { "x-test-user": "unlisted-admin", connection: "close" },
  });
  assert.equal(unlistedAdmin.status, 403, "an email outside the allowlist is rejected");

  const unverifiedSecondAdmin = await fetch(protectedUrls[0], {
    headers: { "x-test-user": "unverified-second-admin", connection: "close" },
  });
  assert.equal(unverifiedSecondAdmin.status, 403, "an unverified allowlisted address is rejected");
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
    body: JSON.stringify({ status: "rejected", rejectionReason: "Only an admin can set this reason." }),
  };

  const anonymous = await fetch(url, init);
  assert.equal(anonymous.status, 401);

  const customer = await fetch(url, {
    ...init,
    headers: { ...init.headers, "x-test-user": "customer" },
  });
  assert.equal(customer.status, 403);

  const retryUrl = `${url}/email/retry`;
  const retryInit = {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ event: "accepted" }),
  };
  assert.equal((await fetch(retryUrl, retryInit)).status, 401);
  assert.equal((await fetch(retryUrl, {
    ...retryInit,
    headers: { ...retryInit.headers, "x-test-user": "customer" },
  })).status, 403);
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
      paymentTime: "12:34",
      note: "",
      website: "",
    }),
  });
  assert.equal(inconsistent.status, 400);
});

test("customer order contract requires an account name and accepts an empty optional phone number", () => {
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
    paymentTime: "12:34",
    note: "",
    website: "",
  });
  assert.equal(parsed.success, true);
  const invalidEmail = CreateCustomerOrderBody.safeParse({
    customerName: "Customer",
    customerPhone: "",
    customerEmail: "not-an-email",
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
    paymentTime: "12:34",
    note: "",
    website: "",
  });
  assert.equal(invalidEmail.success, false, "an optional email is validated when present");

  const missingName = CreateCustomerOrderBody.safeParse({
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
    paymentTime: "12:34",
    note: "",
    website: "",
  });
  assert.equal(missingName.success, false);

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
    paymentTime: "12:34",
    note: "",
    website: "",
  });
  assert.equal(missingPaymentMethod.success, false);
});

test("payment receipt signatures must match the declared file type", () => {
  assert.equal(isPaymentProofContentValid("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0x00])), true);
  assert.equal(isPaymentProofContentValid("image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isPaymentProofContentValid("image/webp", new TextEncoder().encode("RIFF0000WEBP")), true);
  assert.equal(isPaymentProofContentValid("application/pdf", new TextEncoder().encode("%PDF-1.7")), true);
  assert.equal(isPaymentProofContentValid("image/png", new TextEncoder().encode("%PDF-1.7")), false);
});
