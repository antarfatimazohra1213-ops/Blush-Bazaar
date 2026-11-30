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
  const { ObjectStorageService } = await import("../lib/objectStorage");
  const proofStorage = new ObjectStorageService();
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
  let createdProofPath = "";

  t.after(async () => {
    if (createdReference) {
      await db.delete(customerOrders).where(eq(customerOrders.reference, createdReference));
    }
    if (createdProofPath) {
      await proofStorage.deleteObjectEntity(createdProofPath).catch(() => undefined);
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const orderPayload = {
    customerName: "  Moonlight  ",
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
    paymentTime: "12:34",
    note: "",
    website: "",
  };
  const blankNameResponse = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ ...orderPayload, customerName: "   " }),
  });
  assert.equal(blankNameResponse.status, 400, "the backend rejects whitespace-only account names");

  const createResponse = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify(orderPayload),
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
    paymentTime: string | null;
    hasPaymentProof: boolean;
    requestedTotalDzd: number | null;
    statusHistory: Array<{ status: string; changedAt: string }>;
  };
  assert.equal(pending.reference, created.reference);
  assert.equal(pending.items[0]?.playerId, "712345678");
  assert.equal(pending.items[0]?.quantity, 2);
  assert.equal(pending.items[0]?.unitDzd, 1000);
  assert.equal(pending.requestedTotalDzd, 2000);
  assert.equal(pending.paymentMethod, "binance");
  assert.equal(pending.paymentTime, "12:34");
  assert.equal(pending.hasPaymentProof, false);
  assert.deepEqual(pending.statusHistory.map((event) => event.status), ["pending"]);

  const proofBytes = Buffer.from("%PDF-1.7\nCelestia receipt test\n");
  const wrongTokenUpload = await fetch(`${baseUrl}/orders/${created.reference}/payment-proof/upload-url`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Order-Access-Token": "C".repeat(created.trackingToken.length),
      connection: "close",
    },
    body: JSON.stringify({
      name: "receipt.pdf",
      size: proofBytes.length,
      contentType: "application/pdf",
    }),
  });
  assert.equal(wrongTokenUpload.status, 404);
  const uploadTicketResponse = await fetch(`${baseUrl}/orders/${created.reference}/payment-proof/upload-url`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Order-Access-Token": created.trackingToken,
      connection: "close",
    },
    body: JSON.stringify({
      name: "receipt.pdf",
      size: proofBytes.length,
      contentType: "application/pdf",
    }),
  });
  assert.equal(uploadTicketResponse.status, 200);
  const uploadTicket = await uploadTicketResponse.json() as { uploadURL: string; objectPath: string };
  createdProofPath = uploadTicket.objectPath;
  assert.match(createdProofPath, /^\/objects\/uploads\/[a-f0-9-]{36}$/i);
  const uploadedProof = await fetch(uploadTicket.uploadURL, {
    method: "PUT",
    headers: { "content-type": "application/pdf" },
    body: proofBytes,
  });
  assert.ok(uploadedProof.ok, "the receipt uploads directly to private object storage");
  const completedProof = await fetch(`${baseUrl}/orders/${created.reference}/payment-proof/complete`, {
    method: "POST",
    headers: { "X-Order-Access-Token": created.trackingToken, connection: "close" },
  });
  const completedProofBody = await completedProof.json() as { uploaded?: boolean; error?: string };
  assert.equal(completedProof.status, 200, JSON.stringify(completedProofBody));
  assert.equal(completedProofBody.uploaded, true);
  const statusWithProof = await fetch(statusUrl, { headers: privateHeaders });
  assert.equal(statusWithProof.status, 200);
  assert.equal((await statusWithProof.json() as { hasPaymentProof: boolean }).hasPaymentProof, true);

  const adminNotifications = await fetch(`${baseUrl}/admin/order-notifications`, {
    headers: { connection: "close" },
  });
  assert.equal(adminNotifications.status, 200);
  const notificationData = await adminNotifications.json() as {
    unreadCount: number;
    notifications: Array<{ id: string; reference: string; readAt: string | null }>;
  };
  const newOrderNotification = notificationData.notifications.find((item) => item.reference === created.reference);
  assert.ok(newOrderNotification, "a new-order alert is persisted with the order");
  assert.equal(newOrderNotification.readAt, null);
  const markedRead = await fetch(`${baseUrl}/admin/order-notifications/${newOrderNotification.id}/read`, {
    method: "PATCH",
    headers: { connection: "close" },
  });
  assert.equal(markedRead.status, 200);

  const paymentSettings = await fetch(`${baseUrl}/admin/order-payment-methods`, {
    headers: { connection: "close" },
  });
  assert.equal(paymentSettings.status, 200);
  const paymentSettingsData = await paymentSettings.json() as {
    methods: Array<{ method: string; editable: boolean; accountDetails: string }>;
  };
  assert.deepEqual(paymentSettingsData.methods.map((entry) => entry.method).sort(), ["baridimob", "binance", "ccp"]);
  assert.equal(paymentSettingsData.methods.find((entry) => entry.method === "binance")?.editable, false);

  const publicPaymentSettings = await fetch(`${baseUrl}/order-payment-methods`, {
    headers: { connection: "close" },
  });
  assert.equal(publicPaymentSettings.status, 200);
  const publicPaymentSettingsData = await publicPaymentSettings.json() as {
    methods: Array<{ method: string; accountDetails: string }>;
  };
  assert.equal(
    publicPaymentSettingsData.methods.find((entry) => entry.method === "baridimob")?.accountDetails,
    "00799999004286915497",
    "BaridiMob settings retain the supplied leading zeros",
  );

  const privateProofDownload = await fetch(`${baseUrl}/admin/orders/${created.id}/payment-proof`, {
    headers: { connection: "close" },
  });
  assert.equal(privateProofDownload.status, 200);
  assert.match(privateProofDownload.headers.get("content-disposition") ?? "", /receipt\.pdf/);
  assert.deepEqual(Buffer.from(await privateProofDownload.arrayBuffer()), proofBytes);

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
  const searchResults = await adminSearch.json() as { orders: Array<{ reference: string; status: string; customerName: string; paymentMethod: string | null; hasPaymentProof: boolean; paymentProofFileName: string | null }> };
  assert.equal(searchResults.orders.length, 1);
  assert.equal(searchResults.orders[0]?.reference, created.reference);
  assert.equal(searchResults.orders[0]?.status, "completed");
  assert.equal(searchResults.orders[0]?.customerName, "Moonlight");
  assert.equal(searchResults.orders[0]?.paymentMethod, "binance");
  assert.equal(searchResults.orders[0]?.hasPaymentProof, true);
  assert.equal(searchResults.orders[0]?.paymentProofFileName, "receipt.pdf");

  const adminList = await fetch(`${baseUrl}/admin/orders?page=1`, {
    headers: { connection: "close" },
  });
  assert.equal(adminList.status, 200, "the full admin response remains valid for legacy orders without a payment method");
  const allOrders = await adminList.json() as { orders: Array<{ reference: string; paymentMethod: string | null }> };
  assert.ok(allOrders.orders.some((order) => order.reference === created.reference && order.paymentMethod === "binance"));
});
