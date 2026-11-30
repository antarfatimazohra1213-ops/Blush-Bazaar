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
  const previousEmailEnabled = process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED;
  const previousFromEmail = process.env.RESEND_FROM_EMAIL;
  process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED = "true";
  process.env.RESEND_FROM_EMAIL = "orders@example.test";
  const emailSendEvents: string[] = [];
  const app = express();
  app.use(express.json());
  app.use(createApiRouter(adminGuard, async (order, event) => {
    emailSendEvents.push(event);
    assert.equal(order.customerEmail, "customer@example.com");
    assert.equal(order.customerLanguage, "ar");
    assert.equal(order.reference.startsWith("CEL-"), true);
    if (event === "accepted" && emailSendEvents.filter((entry) => entry === "accepted").length === 1) {
      throw new Error("simulated_delivery_failure");
    }
    if (event === "completed" && emailSendEvents.filter((entry) => entry === "completed").length === 1) {
      throw new Error("simulated_delivery_failure");
    }
  }));
  const server = app.listen(0);
  await once(server, "listening");

  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const createdReferences: string[] = [];
  let createdProofPath = "";

  const emailSettingsAtStart = await fetch(`${baseUrl}/admin/order-email-settings`, {
    headers: { connection: "close" },
  });
  assert.equal(emailSettingsAtStart.status, 200);
  assert.deepEqual(await emailSettingsAtStart.json(), { enabled: true }, "admin settings reveal only the enabled state");

  t.after(async () => {
    for (const reference of createdReferences) {
      await db.delete(customerOrders).where(eq(customerOrders.reference, reference));
    }
    if (createdProofPath) {
      await proofStorage.deleteObjectEntity(createdProofPath).catch(() => undefined);
    }
    if (previousEmailEnabled === undefined) delete process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED;
    else process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED = previousEmailEnabled;
    if (previousFromEmail === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = previousFromEmail;
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  const orderPayload = {
    customerName: "  Moonlight  ",
    customerPhone: "",
    customerEmail: "customer@example.com",
    customerLanguage: "ar",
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
  createdReferences.push(created.reference);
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
  assert.equal("customerEmail" in pending, false, "private tracking does not reveal customer email");
  assert.equal("customerLanguage" in pending, false, "private tracking does not expose the customer's email language");
  assert.equal("acceptanceEmailStatus" in pending, false, "private tracking does not expose email delivery logs");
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
  assert.equal(prematureProcessing.status, 200, "admins may move directly to any status");

  for (const status of ["accepted", "processing", "completed"]) {
    const response = await fetch(`${baseUrl}/admin/orders/${created.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ status }),
    });
    assert.equal(response.status, 200);
    const result = await response.json() as {
      order: {
        status: string;
        statusHistory: Array<{ status: string }>;
        customerEmail: string | null;
        customerLanguage: string;
        acceptanceEmailStatus: string;
        acceptanceEmailAttempts: number;
        completionEmailStatus: string;
        completionEmailAttempts: number;
      };
    };
    assert.equal(result.order.status, status);
    if (status === "accepted") {
      assert.equal(result.order.customerEmail, "customer@example.com");
      assert.equal(result.order.customerLanguage, "ar");
      assert.equal(result.order.acceptanceEmailStatus, "failed");
      assert.equal(result.order.acceptanceEmailAttempts, 1);
      assert.equal(result.order.completionEmailStatus, "not_started");
    }
    if (status === "completed") {
      assert.equal(result.order.customerEmail, "customer@example.com");
      assert.equal(result.order.acceptanceEmailStatus, "failed");
      assert.equal(result.order.completionEmailStatus, "failed");
      assert.equal(result.order.completionEmailAttempts, 1);
    }
  }

  assert.deepEqual(emailSendEvents, ["accepted", "completed"], "only the first Accepted and Completed transitions send emails");
  const repeatedCompletedStatus = await fetch(`${baseUrl}/admin/orders/${created.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ status: "completed" }),
  });
  assert.equal(repeatedCompletedStatus.status, 200);
  assert.deepEqual(emailSendEvents, ["accepted", "completed"], "repeating a status does not send a duplicate");

  const retriedAcceptanceEmail = await fetch(`${baseUrl}/admin/orders/${created.id}/email/retry`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ event: "accepted" }),
  });
  assert.equal(retriedAcceptanceEmail.status, 200);
  const retriedAcceptanceData = await retriedAcceptanceEmail.json() as {
    order: { acceptanceEmailStatus: string; acceptanceEmailAttempts: number };
  };
  assert.equal(retriedAcceptanceData.order.acceptanceEmailStatus, "sent");
  assert.equal(retriedAcceptanceData.order.acceptanceEmailAttempts, 2);
  assert.deepEqual(emailSendEvents, ["accepted", "completed", "accepted"], "admin can retry a failed Accepted notice");

  const retriedCompletionEmail = await fetch(`${baseUrl}/admin/orders/${created.id}/email/retry`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ event: "completed" }),
  });
  assert.equal(retriedCompletionEmail.status, 200);
  const retriedCompletionData = await retriedCompletionEmail.json() as {
    order: { completionEmailStatus: string; completionEmailAttempts: number };
  };
  assert.equal(retriedCompletionData.order.completionEmailStatus, "sent");
  assert.equal(retriedCompletionData.order.completionEmailAttempts, 2);
  assert.deepEqual(emailSendEvents, ["accepted", "completed", "accepted", "completed"], "admin can retry a failed Completed notice");

  const retrySentCompleted = await fetch(`${baseUrl}/admin/orders/${created.id}/email/retry`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ event: "completed" }),
  });
  assert.equal(retrySentCompleted.status, 409, "a delivered status email cannot be sent again");
  assert.deepEqual(emailSendEvents, ["accepted", "completed", "accepted", "completed"]);

  const updated = await fetch(statusUrl, { headers: privateHeaders });
  assert.equal(updated.status, 200);
  const completed = await updated.json() as { status: string; statusHistory: Array<{ status: string }> };
  assert.equal(completed.status, "completed");
  assert.deepEqual(completed.statusHistory.map((event) => event.status), [
    "pending",
    "processing",
    "accepted",
    "processing",
    "completed",
  ]);

  const adminSearch = await fetch(`${baseUrl}/admin/orders?search=${created.reference}`, {
    headers: { connection: "close" },
  });
  assert.equal(adminSearch.status, 200);
  const searchResults = await adminSearch.json() as { orders: Array<{
    reference: string;
    status: string;
    customerName: string;
    customerEmail: string | null;
    paymentMethod: string | null;
    hasPaymentProof: boolean;
    paymentProofFileName: string | null;
    completionEmailStatus: string;
    acceptanceEmailStatus: string;
  }> };
  assert.equal(searchResults.orders.length, 1);
  assert.equal(searchResults.orders[0]?.reference, created.reference);
  assert.equal(searchResults.orders[0]?.status, "completed");
  assert.equal(searchResults.orders[0]?.customerName, "Moonlight");
  assert.equal(searchResults.orders[0]?.customerEmail, "customer@example.com");
  assert.equal(searchResults.orders[0]?.completionEmailStatus, "sent");
  assert.equal(searchResults.orders[0]?.acceptanceEmailStatus, "sent");
  assert.equal(searchResults.orders[0]?.paymentMethod, "binance");
  assert.equal(searchResults.orders[0]?.hasPaymentProof, true);
  assert.equal(searchResults.orders[0]?.paymentProofFileName, "receipt.pdf");

  const adminList = await fetch(`${baseUrl}/admin/orders?page=1`, {
    headers: { connection: "close" },
  });
  assert.equal(adminList.status, 200, "the full admin response remains valid for legacy orders without a payment method");
  const allOrders = await adminList.json() as { orders: Array<{ reference: string; paymentMethod: string | null }> };
  assert.ok(allOrders.orders.some((order) => order.reference === created.reference && order.paymentMethod === "binance"));

  const setStatusAndReason = async (status: string, rejectionReason?: string | null) => {
    const response = await fetch(`${baseUrl}/admin/orders/${created.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ status, ...(rejectionReason === undefined ? {} : { rejectionReason }) }),
    });
    assert.equal(response.status, 200, `admin can set ${status}`);
    return await response.json() as {
      order: { status: string; rejectionReason: string | null; statusHistory: Array<{ status: string }> };
    };
  };
  const rejection = await setStatusAndReason("rejected", "  Payment amount does not match.  ");
  assert.equal(rejection.order.rejectionReason, "Payment amount does not match.");
  let tracking = await (await fetch(statusUrl, { headers: privateHeaders })).json() as {
    status: string; rejectionReason: string | null; statusHistory: Array<{ status: string }>;
  };
  assert.equal(tracking.status, "rejected");
  assert.equal(tracking.rejectionReason, "Payment amount does not match.");

  const editedRejection = await setStatusAndReason("rejected", "يرجى إرسال إيصال دفع واضح.");
  assert.equal(editedRejection.order.rejectionReason, "يرجى إرسال إيصال دفع واضح.");
  assert.equal(editedRejection.order.statusHistory.length, rejection.order.statusHistory.length,
    "editing a note does not fabricate a status change");
  const [persistedRejection] = await db.select().from(customerOrders).where(eq(customerOrders.id, created.id));
  assert.equal(persistedRejection?.rejectionReason, "يرجى إرسال إيصال دفع واضح.");

  const reopened = await setStatusAndReason("accepted");
  assert.equal(reopened.order.rejectionReason, "يرجى إرسال إيصال دفع واضح.", "reopening preserves the editable note");
  tracking = await (await fetch(statusUrl, { headers: privateHeaders })).json() as typeof tracking;
  assert.equal(tracking.status, "accepted");
  assert.equal(tracking.rejectionReason, null, "a previous rejection is not an active customer notice");
  assert.equal(tracking.statusHistory.at(-1)?.status, "accepted");

  for (const from of ["pending", "accepted", "rejected", "processing", "completed"]) {
    await setStatusAndReason(from);
    for (const to of ["pending", "accepted", "rejected", "processing", "completed"]) {
      await setStatusAndReason(from);
      const changed = await setStatusAndReason(to);
      assert.equal(changed.order.status, to, `${from} -> ${to} is allowed`);
    }
  }
  const clearedReason = await setStatusAndReason("rejected", "");
  assert.equal(clearedReason.order.rejectionReason, null);
  const excessiveReason = await fetch(`${baseUrl}/admin/orders/${created.id}`, {
    method: "PATCH", headers: adminHeaders,
    body: JSON.stringify({ status: "rejected", rejectionReason: "x".repeat(2001) }),
  });
  assert.equal(excessiveReason.status, 400, "rejection notes are length-limited");
  assert.deepEqual(emailSendEvents, ["accepted", "completed", "accepted", "completed"],
    "reversals preserve existing once-per-event email deduplication");

  process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED = "false";
  const disabledCreateResponse = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ ...orderPayload, customerName: "No Email Yet" }),
  });
  assert.equal(disabledCreateResponse.status, 201);
  const disabledCreated = await disabledCreateResponse.json() as { id: string; reference: string };
  createdReferences.push(disabledCreated.reference);
  const disabledSettings = await fetch(`${baseUrl}/admin/order-email-settings`, {
    headers: { connection: "close" },
  });
  assert.equal(disabledSettings.status, 200);
  assert.deepEqual(await disabledSettings.json(), { enabled: false });
  const acceptedWhileDisabled = await fetch(`${baseUrl}/admin/orders/${disabledCreated.id}`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ status: "accepted" }),
  });
  assert.equal(acceptedWhileDisabled.status, 200);
  const disabledEmailState = await acceptedWhileDisabled.json() as {
    order: { acceptanceEmailStatus: string; acceptanceEmailAttempts: number };
  };
  assert.equal(disabledEmailState.order.acceptanceEmailStatus, "not_configured");
  assert.equal(disabledEmailState.order.acceptanceEmailAttempts, 0);
  assert.deepEqual(emailSendEvents, ["accepted", "completed", "accepted", "completed"], "no sender is called while email delivery is disabled");

  process.env.RESEND_EMAIL_NOTIFICATIONS_ENABLED = "true";
  const retryAfterConfiguration = await fetch(`${baseUrl}/admin/orders/${disabledCreated.id}/email/retry`, {
    method: "POST",
    headers: { "content-type": "application/json", connection: "close" },
    body: JSON.stringify({ event: "accepted" }),
  });
  assert.equal(retryAfterConfiguration.status, 200);
  const configuredRetryState = await retryAfterConfiguration.json() as {
    order: { acceptanceEmailStatus: string; acceptanceEmailAttempts: number };
  };
  assert.equal(configuredRetryState.order.acceptanceEmailStatus, "sent");
  assert.equal(configuredRetryState.order.acceptanceEmailAttempts, 1);
  assert.deepEqual(emailSendEvents, ["accepted", "completed", "accepted", "completed", "accepted"]);
});
