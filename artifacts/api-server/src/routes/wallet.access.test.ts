import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type Response } from "express";
import { PgDialect } from "drizzle-orm/pg-core";
import test from "node:test";
import { walletNotifications, walletOrderPayments, walletRefunds, walletTopUps, walletTransactions } from "@workspace/db/schema";
import { createRequireStoreAdmin } from "../middlewares/storeAdmin";
import { createWalletRouter, customerAvailablePaymentMethods, customerWalletOwnerFilter } from "./wallet";

const reviewEndpoints = [
  "/admin/wallet/top-ups/not-a-uuid/approve",
  "/admin/wallet/top-ups/not-a-uuid/reject",
  "/admin/wallet/refunds/not-a-uuid/approve",
  "/admin/wallet/refunds/not-a-uuid/reject",
  "/admin/wallet/order-payments/not-a-uuid/approve",
  "/admin/wallet/order-payments/not-a-uuid/reject",
];

test("wallet review endpoints reject unauthenticated and customer requests", async (t) => {
  const adminGuard = createRequireStoreAdmin({
    getUserId: (req) => req.get("x-test-user"),
    getAdminEmail: () => "admin@example.test",
    getClient: () => ({
      users: {
        async getUser(userId) {
          const isAdmin = userId === "admin-1" || userId === "admin-unverified";
          return {
            emailAddresses: [{
              emailAddress: isAdmin ? "ADMIN@example.test" : "customer@example.test",
              verification: { status: userId === "admin-unverified" ? "unverified" : "verified" },
            }],
          };
        },
      },
    }),
  });
  const app = express();
  app.use(express.json());
  app.use(createWalletRouter(adminGuard));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  for (const endpoint of reviewEndpoints) {
    const unauthenticated = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json", connection: "close" },
      body: "{}",
    });
    assert.equal(unauthenticated.status, 401, `${endpoint} must reject unauthenticated requests`);

    const customer = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "customer-1",
        connection: "close",
      },
      body: "{}",
    });
    assert.equal(customer.status, 403, `${endpoint} must reject regular customers`);

    const unverifiedAdmin = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-unverified",
        connection: "close",
      },
      body: "{}",
    });
    assert.equal(unverifiedAdmin.status, 403, `${endpoint} must reject an unverified admin email`);

    const admin = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-1",
        connection: "close",
      },
      body: "{}",
    });
    assert.equal(admin.status, 400, `${endpoint} should reach request validation for an authorized admin`);
    assert.deepEqual(await admin.json(), { error: "invalid_moderation_request" });
  }
});

test("wallet payment settings can only be changed by a verified store admin", async (t) => {
  const adminGuard = createRequireStoreAdmin({
    getUserId: (req) => req.get("x-test-user"),
    getAdminEmail: () => "admin@example.test",
    getClient: () => ({
      users: {
        async getUser(userId) {
          return {
            emailAddresses: [{
              emailAddress: userId === "admin-1" ? "ADMIN@example.test" : "customer@example.test",
              verification: { status: "verified" },
            }],
          };
        },
      },
    }),
  });
  const savedSettings: Array<{
    method: string;
    enabled: boolean;
    instructions: string;
    complianceConfirmed: boolean;
  }> = [];
  const app = express();
  app.use(express.json());
  app.use(createWalletRouter(adminGuard, {
    async savePaymentMethodSettings(_req, settings) {
      savedSettings.push(settings);
      return {
        method: settings.method,
        enabled: settings.enabled,
        instructions: settings.instructions,
        complianceConfirmedAt: "2026-11-29T12:00:00.000Z",
      };
    },
  }));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin/wallet/payment-methods/baridimob`;
  const body = JSON.stringify({
    enabled: true,
    instructions: "Transfer using the store account",
    complianceConfirmed: true,
  });

  for (const invalidSetup of [
    { enabled: true, instructions: "Transfer instructions", complianceConfirmed: false },
    { enabled: true, instructions: "Short", complianceConfirmed: true },
    { enabled: true, instructions: "   Short   ", complianceConfirmed: true },
  ]) {
    const response = await fetch(url, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-1",
        connection: "close",
      },
      body: JSON.stringify(invalidSetup),
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "payment_setup_incomplete" });
  }
  assert.deepEqual(savedSettings, [], "incomplete setups must not be saved");

  const unauthenticated = await fetch(url, {
    method: "PUT",
    headers: { "content-type": "application/json", connection: "close" },
    body,
  });
  assert.equal(unauthenticated.status, 401);

  const customer = await fetch(url, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-test-user": "customer-1",
      connection: "close",
    },
    body,
  });
  assert.equal(customer.status, 403);
  assert.deepEqual(savedSettings, [], "unauthorized callers must not change payment settings");

  const admin = await fetch(url, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-test-user": "admin-1",
      connection: "close",
    },
    body,
  });
  assert.equal(admin.status, 200);
  assert.deepEqual(await admin.json(), {
    method: "baridimob",
    enabled: true,
    instructions: "Transfer using the store account",
    complianceConfirmedAt: "2026-11-29T12:00:00.000Z",
  });
  assert.deepEqual(savedSettings, [{
    method: "baridimob",
    enabled: true,
    instructions: "Transfer using the store account",
    complianceConfirmed: true,
  }]);
});

test("customers only receive enabled payment methods with instructions and confirmed compliance", () => {
  const confirmedAt = new Date("2026-11-29T12:00:00.000Z");
  const methods = customerAvailablePaymentMethods([
    {
      method: "baridimob",
      enabled: false,
      instructions: "Complete transfer instructions",
      complianceConfirmedAt: confirmedAt,
    },
    {
      method: "ccp",
      enabled: true,
      instructions: "Complete transfer instructions",
      complianceConfirmedAt: null,
    },
    {
      method: "binance",
      enabled: true,
      instructions: "Short",
      complianceConfirmedAt: confirmedAt,
    },
    {
      method: "baridimob",
      enabled: true,
      instructions: "  Transfer to the verified store account  ",
      complianceConfirmedAt: confirmedAt,
    },
  ]);

  assert.deepEqual(methods, [{
    method: "baridimob",
    enabled: true,
    instructions: "Transfer to the verified store account",
  }]);
});

test("customer wallet records are filtered by the signed-in customer ID", () => {
  const response = { locals: { walletUserId: "customer-42" } } as unknown as Response;
  const dialect = new PgDialect();
  const customerColumns = [
    walletTopUps.clerkUserId,
    walletRefunds.clerkUserId,
    walletOrderPayments.clerkUserId,
    walletTransactions.clerkUserId,
    walletNotifications.clerkUserId,
  ];

  for (const column of customerColumns) {
    const query = dialect.sqlToQuery(customerWalletOwnerFilter(response, column));
    assert.match(query.sql, /clerk_user_id/);
    assert.deepEqual(query.params, ["customer-42"]);
  }
});
