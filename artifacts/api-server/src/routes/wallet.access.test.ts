import assert from "node:assert/strict";
import { once } from "node:events";
import express, { type Response } from "express";
import { PgDialect } from "drizzle-orm/pg-core";
import test from "node:test";
import { walletNotifications, walletOrderPayments, walletRefunds, walletTopUps, walletTransactions } from "@workspace/db/schema";
import { createRequireStoreAdmin } from "../middlewares/storeAdmin";
import { createApiRouter } from "./index";
import { createWalletRouter, customerAvailablePaymentMethods, customerWalletOwnerFilter, newTopUpSchema } from "./wallet";

const reviewEndpoints = [
  "/admin/wallet/top-ups/not-a-uuid/approve",
  "/admin/wallet/top-ups/not-a-uuid/reject",
  "/admin/wallet/refunds/not-a-uuid/approve",
  "/admin/wallet/refunds/not-a-uuid/reject",
  "/admin/wallet/order-payments/not-a-uuid/approve",
  "/admin/wallet/order-payments/not-a-uuid/reject",
];

function createTestAdminGuard(initialBoundAdminUserId: string | null = null) {
  let boundAdminUserId = initialBoundAdminUserId;
  let claimAttempts = 0;
  const adminGuard = createRequireStoreAdmin({
    getUserId: (req) => req.get("x-test-user"),
    getAdminEmails: () => ["admin@example.test"],
    getClient: () => ({
      users: {
        async getUser(userId) {
          const emailId = `${userId}-primary`;
          const hasConfiguredAddress = [
            "admin-1",
            "admin-unverified",
            "other-matching",
            "admin-secondary-only",
          ].includes(userId);
          const primaryEmail = userId === "admin-secondary-only"
            ? "customer@example.test"
            : hasConfiguredAddress ? "ADMIN@example.test" : "customer@example.test";
          return {
            primaryEmailAddressId: emailId,
            emailAddresses: [
              {
                id: emailId,
                emailAddress: primaryEmail,
                verification: { status: userId === "admin-unverified" ? "unverified" : "verified" },
              },
              ...(userId === "admin-secondary-only"
                ? [{
                    id: `${userId}-secondary`,
                    emailAddress: "ADMIN@example.test",
                    verification: { status: "verified" },
                  }]
                : []),
            ],
          };
        },
      },
    }),
    getBoundAdminUserId: async () => boundAdminUserId,
    claimFirstAdminUserId: async (userId) => {
      claimAttempts += 1;
      if (!boundAdminUserId) boundAdminUserId = userId;
      return boundAdminUserId;
    },
    replaceBoundAdminUserId: async (previousUserId, nextUserId) => {
      if (boundAdminUserId === previousUserId) boundAdminUserId = nextUserId;
      return boundAdminUserId;
    },
  });

  return {
    adminGuard,
    getBoundAdminUserId: () => boundAdminUserId,
    getClaimAttempts: () => claimAttempts,
  };
}

test("the API admin prefix rejects unauthenticated and customer requests before routing", async (t) => {
  const { adminGuard } = createTestAdminGuard();
  const app = express();
  app.use(createApiRouter(adminGuard));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin/not-a-real-action`;

  const unauthenticated = await fetch(url, { headers: { connection: "close" } });
  assert.equal(unauthenticated.status, 401);

  const customer = await fetch(`${url}?role=admin`, {
    headers: {
      "x-test-user": "customer-1",
      connection: "close",
    },
  });
  assert.equal(customer.status, 403);

  const authorizedAdmin = await fetch(url, {
    headers: {
      "x-test-user": "admin-1",
      connection: "close",
    },
  });
  assert.equal(authorizedAdmin.status, 404, "a verified bound admin passes the shared gate before route lookup");
});

test("the admin access probe only confirms the first verified, bound administrator", async (t) => {
  const admin = createTestAdminGuard();
  const app = express();
  app.use(createApiRouter(admin.adminGuard));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin/access`;

  const unauthenticated = await fetch(url, { headers: { connection: "close" } });
  assert.equal(unauthenticated.status, 401);

  const customer = await fetch(`${url}?role=admin`, {
    headers: { "x-test-user": "customer-1", connection: "close" },
  });
  assert.equal(customer.status, 403);

  const authorized = await fetch(url, {
    headers: { "x-test-user": "admin-1", connection: "close" },
  });
  assert.equal(authorized.status, 200);
  assert.deepEqual(await authorized.json(), { authorized: true });

  const secondMatchingAccount = await fetch(url, {
    headers: { "x-test-user": "other-matching", connection: "close" },
  });
  assert.equal(secondMatchingAccount.status, 403);
  assert.equal(admin.getBoundAdminUserId(), "admin-1");
});

test("a verified administrator can reclaim a binding when the old account lost the authorized email", async (t) => {
  const admin = createTestAdminGuard("previous-admin");
  const app = express();
  app.use(createApiRouter(admin.adminGuard));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin/access`;

  const currentAuthorizedAccount = await fetch(url, {
    headers: { "x-test-user": "admin-1", connection: "close" },
  });
  assert.equal(currentAuthorizedAccount.status, 200);
  assert.deepEqual(await currentAuthorizedAccount.json(), { authorized: true });
  assert.equal(admin.getBoundAdminUserId(), "admin-1");

  const formerAccount = await fetch(url, {
    headers: { "x-test-user": "previous-admin", connection: "close" },
  });
  assert.equal(formerAccount.status, 403);
});

test("wallet review endpoints reject unauthenticated and customer requests", async (t) => {
  const admin = createTestAdminGuard();
  const { adminGuard } = admin;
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
      body: JSON.stringify({ role: "admin", email: "admin@example.test" }),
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

    const secondaryEmailAccount = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-secondary-only",
        connection: "close",
      },
      body: "{}",
    });
    assert.equal(secondaryEmailAccount.status, 403, `${endpoint} must require the authorized email as primary`);

    const authorizedAdmin = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-1",
        connection: "close",
      },
      body: "{}",
    });
    assert.equal(authorizedAdmin.status, 400, `${endpoint} should reach request validation for the authorized admin`);
    assert.deepEqual(await authorizedAdmin.json(), { error: "invalid_moderation_request" });

    const otherAccountWithMatchingEmail = await fetch(`${baseUrl}${endpoint}?admin=true`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "other-matching",
        connection: "close",
      },
      body: JSON.stringify({ role: "admin", isAdmin: true }),
    });
    assert.equal(otherAccountWithMatchingEmail.status, 403, `${endpoint} must reject a different account after setup`);
  }
  assert.equal(admin.getBoundAdminUserId(), "admin-1", "the first verified primary-email account should be bound");
  assert.equal(admin.getClaimAttempts(), 1, "later matching accounts must not replace the stored administrator");
});

test("top-up approvals require a valid exact credit amount from the administrator", async (t) => {
  const { adminGuard } = createTestAdminGuard();
  const app = express();
  app.use(express.json());
  app.use(createWalletRouter(adminGuard));
  const server = app.listen(0);
  await once(server, "listening");
  t.after(() => server.close());

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin/wallet/top-ups/11111111-1111-4111-8111-111111111111/approve`;
  for (const body of [
    { adminNote: "Payment confirmed" },
    { adminNote: "Payment confirmed", creditedAmountDzd: "0" },
    { adminNote: "Payment confirmed", creditedAmountDzd: "100000001" },
    { adminNote: "Payment confirmed", creditedAmountDzd: "750", status: "approved" },
  ]) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user": "admin-1",
        connection: "close",
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "invalid_moderation_request" });
  }
});

test("wallet payment settings can only be changed by a verified store admin", async (t) => {
  const { adminGuard } = createTestAdminGuard();
  const savedSettings: Array<{
    method: string;
    enabled: boolean;
    instructions: string;
    complianceConfirmed: boolean;
    updatedBy: string;
    complianceConfirmedBy: string | null;
    complianceConfirmedAt: Date | null;
  }> = [];
  const app = express();
  app.use(express.json());
  app.use(createWalletRouter(adminGuard, {
    async savePaymentMethodSettings(settings) {
      savedSettings.push(settings);
      return {
        method: settings.method,
        enabled: settings.enabled,
        instructions: settings.instructions,
        complianceConfirmedAt: settings.enabled ? "2026-11-29T12:00:00.000Z" : null,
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
  assert.equal(savedSettings.length, 0, "incomplete setups must not be saved");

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

  const unverifiedAdmin = await fetch(url, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-test-user": "admin-unverified",
      connection: "close",
    },
    body,
  });
  assert.equal(unverifiedAdmin.status, 403);
  assert.equal(savedSettings.length, 0, "unauthorized callers must not change payment settings");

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
  assert.deepEqual(savedSettings.map(({ complianceConfirmedAt: _confirmedAt, ...settings }) => settings), [{
    method: "baridimob",
    enabled: true,
    instructions: "Transfer using the store account",
    complianceConfirmed: true,
    updatedBy: "admin-1",
    complianceConfirmedBy: "admin-1",
  }]);
  assert.ok(savedSettings[0]?.complianceConfirmedAt instanceof Date);

  const disabled = await fetch(url, {
    method: "PUT",
    headers: {
      "content-type": "application/json",
      "x-test-user": "admin-1",
      connection: "close",
    },
    body: JSON.stringify({
      enabled: false,
      instructions: "",
      complianceConfirmed: false,
    }),
  });
  assert.equal(disabled.status, 200);
  assert.deepEqual(await disabled.json(), {
    method: "baridimob",
    enabled: false,
    instructions: "",
    complianceConfirmedAt: null,
  });
  assert.equal(savedSettings.length, 2);
  assert.deepEqual(savedSettings[1], {
    method: "baridimob",
    enabled: false,
    instructions: "",
    complianceConfirmed: false,
    updatedBy: "admin-1",
    complianceConfirmedBy: null,
    complianceConfirmedAt: null,
  });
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

test("customer deposit requests cannot set approval amounts, status, or wallet balances", () => {
  const request = { amountDzd: "750", method: "ccp" };
  assert.equal(newTopUpSchema.safeParse(request).success, true);
  for (const field of [
    { status: "approved" },
    { creditedAmountDzd: "999" },
    { balanceDzd: "999999" },
    { clerkUserId: "another-user" },
  ]) {
    assert.equal(newTopUpSchema.safeParse({ ...request, ...field }).success, false);
  }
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
