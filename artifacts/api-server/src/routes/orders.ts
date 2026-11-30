import { createHash, createHmac, randomBytes } from "node:crypto";
import { basename, extname } from "node:path";
import { Readable } from "node:stream";
import { Router, type IRouter, type Request, type RequestHandler } from "express";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  CreateCustomerOrderBody,
  CreateCustomerOrderResponse,
  CompleteCustomerOrderProofUploadParams,
  CompleteCustomerOrderProofUploadHeader,
  CompleteCustomerOrderProofUploadResponse,
  DownloadAdminOrderPaymentProofParams,
  GetAdminOrderNotificationsResponse,
  GetAdminOrderPaymentMethodsResponse,
  GetAdminOrderEmailSettingsResponse,
  GetAdminPushNotificationSettingsResponse,
  GetAdminPushSubscriptionStatusBody,
  GetAdminPushSubscriptionStatusResponse,
  GetAdminOrdersQueryParams,
  GetAdminOrdersResponse,
  GetAdminOrderSummaryResponse,
  GetOrderPaymentMethodsResponse,
  GetCustomerOrderStatusHeader,
  GetCustomerOrderStatusParams,
  GetCustomerOrderStatusResponse,
  MarkAdminOrderNotificationReadParams,
  MarkAdminOrderNotificationReadResponse,
  RequestCustomerOrderProofUploadBody,
  RequestCustomerOrderProofUploadHeader,
  RequestCustomerOrderProofUploadParams,
  RequestCustomerOrderProofUploadResponse,
  RetryAdminOrderEmailBody,
  RetryAdminOrderEmailParams,
  SaveAdminPushSubscriptionBody,
  SaveAdminPushSubscriptionResponse,
  DeleteAdminPushSubscriptionBody,
  DeleteAdminPushSubscriptionResponse,
  SendAdminPushTestResponse,
  UpdateAdminOrderPaymentMethodBody,
  UpdateAdminOrderPaymentMethodParams,
  UpdateAdminOrderPaymentMethodResponse,
  UpdateAdminOrderStatusBody,
  UpdateAdminOrderStatusParams,
  UpdateAdminOrderStatusResponse,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import {
  customerOrderNotifications,
  customerOrderPaymentSettings,
  customerOrderProofs,
  customerOrderStatusEvents,
  customerOrders,
  type CustomerOrderStatusEvent,
} from "@workspace/db/schema";
import { requireStoreAdmin, sameOrigin } from "../middlewares/storeAdmin";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import {
  isOrderEmailDeliveryEnabled,
  sendOrderStatusEmail,
  type OrderEmailEvent,
  type OrderStatusEmailData,
} from "../lib/order-status-email";
import {
  adminPushNotificationDependencies,
  deleteAdminPushSubscription,
  getAdminPushSettings,
  getAdminPushSubscriptionStatus,
  saveAdminPushSubscription,
  type AdminPushNotificationDependencies,
} from "../lib/admin-push-notifications";

const HOUR_MS = 60 * 60 * 1000;
const MAX_ORDER_REQUESTS_PER_HOUR = 10;
const ADMIN_PAGE_SIZE = 50;
const MAX_DZD = 2_147_483_647;
const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const BARIDIMOB_PAYMENT_ID = "00799999004286915497";
const PAYMENT_METHODS = ["baridimob", "ccp", "binance"] as const;
const SECRET_LIKE_INPUT = /password|passcode|mot de passe|otp|one[- ]?time|verification code|login code|token|كلمة (?:ال)?(?:مرور|سر)|رمز التحقق|رمز الدخول/i;
const paymentProofStorage = new ObjectStorageService();
const paymentMethodPathSchema = z.enum(PAYMENT_METHODS);
const proofObjectPathSchema = z.string().regex(/^\/objects\/uploads\/[a-f0-9-]{36}$/i);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function makeReference(): string {
  return `CEL-${randomBytes(10).toString("hex").toUpperCase()}`;
}

type OrderStatus = typeof customerOrders.$inferSelect.status;
type StatusHistoryItem = Pick<CustomerOrderStatusEvent, "status" | "changedAt">;
type OrderProofSummary = Pick<
  typeof customerOrderProofs.$inferSelect,
  "fileName" | "sizeBytes" | "uploadedAt"
>;

export function canTransitionOrderStatus(current: OrderStatus, next: OrderStatus): boolean {
  const statuses: OrderStatus[] = ["pending", "accepted", "rejected", "processing", "completed"];
  return statuses.includes(current) && statuses.includes(next);
}

function responseOrder(
  order: typeof customerOrders.$inferSelect,
  statusHistory: StatusHistoryItem[],
  proof: OrderProofSummary | null = null,
) {
  return {
    id: order.id,
    reference: order.reference,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    items: order.items,
    knownSubtotalDzd: order.knownSubtotalDzd,
    requestedTotalDzd: order.requestedTotalDzd,
    unpricedCount: order.unpricedCount,
    paymentMethod: order.paymentMethod,
    paymentTime: order.paymentTime,
    hasPaymentProof: proof?.uploadedAt !== null && proof?.uploadedAt !== undefined,
    paymentProofFileName: proof?.uploadedAt ? proof.fileName : null,
    paymentProofSizeBytes: proof?.uploadedAt ? proof.sizeBytes : null,
    note: order.note,
    rejectionReason: order.rejectionReason,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    statusHistory,
  };
}

function responseAdminOrder(
  order: typeof customerOrders.$inferSelect,
  statusHistory: StatusHistoryItem[],
  proof: OrderProofSummary | null = null,
) {
  return {
    ...responseOrder(order, statusHistory, proof),
    customerEmail: order.customerEmail,
    customerLanguage: order.customerLanguage,
    acceptanceEmailStatus: order.acceptanceEmailStatus,
    acceptanceEmailAttempts: order.acceptanceEmailAttempts,
    acceptanceEmailAttemptedAt: order.acceptanceEmailAttemptedAt,
    acceptanceEmailSentAt: order.acceptanceEmailSentAt,
    acceptanceEmailLastError: order.acceptanceEmailLastError,
    completionEmailStatus: order.completionEmailStatus,
    completionEmailAttempts: order.completionEmailAttempts,
    completionEmailAttemptedAt: order.completionEmailAttemptedAt,
    completionEmailSentAt: order.completionEmailSentAt,
    completionEmailLastError: order.completionEmailLastError,
  };
}

export function isPaymentProofContentValid(contentType: string, bytes: Uint8Array): boolean {
  if (contentType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (contentType === "image/png") {
    return bytes.length >= 8
      && Buffer.from(bytes.subarray(0, 8)).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (contentType === "image/webp") {
    return bytes.length >= 12
      && Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "RIFF"
      && Buffer.from(bytes.subarray(8, 12)).toString("ascii") === "WEBP";
  }
  if (contentType === "application/pdf") {
    return bytes.length >= 5 && Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-";
  }
  return false;
}

function sanitizeProofFileName(value: string): string {
  const leaf = basename(value.replace(/\\/g, "/"));
  return leaf
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .slice(0, 255);
}

function proofMetadataIsValid(name: string, contentType: string): boolean {
  const extension = extname(name).toLowerCase();
  const expectedExtension: Record<string, string[]> = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
    "application/pdf": [".pdf"],
  };
  return Boolean(expectedExtension[contentType]?.includes(extension));
}

async function ensureOrderPaymentSettings(): Promise<void> {
  await db.insert(customerOrderPaymentSettings).values([
    { method: "baridimob", accountDetails: BARIDIMOB_PAYMENT_ID, instructions: "" },
    { method: "ccp", accountDetails: "", instructions: "" },
    {
      method: "binance",
      accountDetails: "1179610083",
      instructions: "Use the provided Binance ID. Confirm the asset and network before sending.",
    },
  ]).onConflictDoNothing();
  await db.update(customerOrderPaymentSettings)
    .set({ accountDetails: BARIDIMOB_PAYMENT_ID })
    .where(and(
      eq(customerOrderPaymentSettings.method, "baridimob"),
      eq(customerOrderPaymentSettings.accountDetails, ""),
    ));
}

async function getOrderPaymentSettings() {
  await ensureOrderPaymentSettings();
  const rows = await db.select().from(customerOrderPaymentSettings);
  const byMethod = new Map(rows.map((row) => [row.method, row]));
  return PAYMENT_METHODS.map((method) => {
    const row = byMethod.get(method);
    return {
      method,
      accountDetails: row?.accountDetails ?? "",
      instructions: row?.instructions ?? "",
      editable: method !== "binance",
      updatedAt: row?.updatedAt ?? null,
    };
  });
}

function currentStatusFallback(order: typeof customerOrders.$inferSelect): StatusHistoryItem[] {
  return [{ status: order.status, changedAt: order.updatedAt }];
}

function statusHistoryByOrder(
  orderIds: string[],
  events: CustomerOrderStatusEvent[],
): Map<string, StatusHistoryItem[]> {
  const history = new Map<string, StatusHistoryItem[]>();
  for (const id of orderIds) history.set(id, []);
  for (const event of events) {
    history.get(event.orderId)?.push({ status: event.status, changedAt: event.changedAt });
  }
  return history;
}

function clientFingerprint(req: Request, secret: string): string {
  const address = req.ip || req.socket.remoteAddress || "unknown";
  return createHmac("sha256", secret).update(address).digest("hex");
}

function inputHasConsistentEstimate(input: ReturnType<typeof CreateCustomerOrderBody.parse>): boolean {
  let knownSubtotal = 0;
  let unpricedCount = 0;

  for (const item of input.items) {
    if (!/^[a-z0-9-]+$/i.test(item.gameSlug)) return false;
    if (SECRET_LIKE_INPUT.test(item.playerId)) return false;
    if (item.unitDzd === null) {
      if (item.lineTotalDzd !== null) return false;
      unpricedCount += 1;
      continue;
    }
    const expectedLineTotal = item.unitDzd * item.quantity;
    if (!Number.isSafeInteger(expectedLineTotal) || item.lineTotalDzd !== expectedLineTotal) return false;
    knownSubtotal += expectedLineTotal;
    if (knownSubtotal > MAX_DZD) return false;
  }

  return knownSubtotal === input.knownSubtotalDzd
    && unpricedCount === input.unpricedCount
    && (unpricedCount > 0
      ? input.requestedTotalDzd === null
      : input.requestedTotalDzd === knownSubtotal);
}

export function createOrdersRouter(
  adminGuard: RequestHandler = requireStoreAdmin,
  emailSender: (order: OrderStatusEmailData, event: OrderEmailEvent) => Promise<void> = sendOrderStatusEmail,
  pushNotifications: AdminPushNotificationDependencies = adminPushNotificationDependencies,
): IRouter {
  const router: IRouter = Router();

  const processOrderEmail = async (orderId: string, event: OrderEmailEvent): Promise<void> => {
    const [current] = await db.select().from(customerOrders)
      .where(eq(customerOrders.id, orderId))
      .limit(1);
    if (!current) return;
    const statusReached = event === "completed"
      ? current.status === "completed"
      : ["accepted", "processing", "completed"].includes(current.status);
    if (!statusReached) return;

    const deliveryStatus = event === "accepted"
      ? current.acceptanceEmailStatus
      : current.completionEmailStatus;

    if (!current.customerEmail) {
      if (deliveryStatus === "not_started" || deliveryStatus === "not_configured") {
        if (event === "accepted") {
          await db.update(customerOrders).set({
            acceptanceEmailStatus: "skipped",
            acceptanceEmailLastError: null,
          }).where(and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.acceptanceEmailStatus, deliveryStatus),
          ));
        } else {
          await db.update(customerOrders).set({
            completionEmailStatus: "skipped",
            completionEmailLastError: null,
          }).where(and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.completionEmailStatus, deliveryStatus),
          ));
        }
      }
      return;
    }

    if (!isOrderEmailDeliveryEnabled()) {
      if (deliveryStatus === "not_started" || deliveryStatus === "not_configured") {
        if (event === "accepted") {
          await db.update(customerOrders).set({
            acceptanceEmailStatus: "not_configured",
            acceptanceEmailLastError: null,
          }).where(and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.acceptanceEmailStatus, deliveryStatus),
          ));
        } else {
          await db.update(customerOrders).set({
            completionEmailStatus: "not_configured",
            completionEmailLastError: null,
          }).where(and(
            eq(customerOrders.id, orderId),
            eq(customerOrders.completionEmailStatus, deliveryStatus),
          ));
        }
      }
      return;
    }

    if (deliveryStatus === "sent" || deliveryStatus === "skipped") return;
    const now = new Date();
    const staleSendingBefore = new Date(now.getTime() - 10 * 60 * 1000);
    const [claimed] = event === "accepted"
      ? await db.update(customerOrders).set({
        acceptanceEmailStatus: "sending",
        acceptanceEmailAttempts: sql`${customerOrders.acceptanceEmailAttempts} + 1`,
        acceptanceEmailAttemptedAt: now,
        acceptanceEmailLastError: null,
      }).where(and(
        eq(customerOrders.id, orderId),
        or(
          eq(customerOrders.acceptanceEmailStatus, "not_started"),
          eq(customerOrders.acceptanceEmailStatus, "not_configured"),
          eq(customerOrders.acceptanceEmailStatus, "failed"),
          and(
            eq(customerOrders.acceptanceEmailStatus, "sending"),
            lt(customerOrders.acceptanceEmailAttemptedAt, staleSendingBefore),
          ),
        ),
      )).returning()
      : await db.update(customerOrders).set({
        completionEmailStatus: "sending",
        completionEmailAttempts: sql`${customerOrders.completionEmailAttempts} + 1`,
        completionEmailAttemptedAt: now,
        completionEmailLastError: null,
      }).where(and(
        eq(customerOrders.id, orderId),
        eq(customerOrders.status, "completed"),
        or(
          eq(customerOrders.completionEmailStatus, "not_started"),
          eq(customerOrders.completionEmailStatus, "not_configured"),
          eq(customerOrders.completionEmailStatus, "failed"),
          and(
            eq(customerOrders.completionEmailStatus, "sending"),
            lt(customerOrders.completionEmailAttemptedAt, staleSendingBefore),
          ),
        ),
      )).returning();
    if (!claimed?.customerEmail) return;

    try {
      await emailSender({
        id: claimed.id,
        reference: claimed.reference,
        customerName: claimed.customerName,
        customerEmail: claimed.customerEmail,
        customerLanguage: claimed.customerLanguage,
        items: claimed.items,
        requestedTotalDzd: claimed.requestedTotalDzd,
        paymentMethod: claimed.paymentMethod,
        updatedAt: claimed.updatedAt,
      }, event);
      if (event === "accepted") {
        await db.update(customerOrders).set({
          acceptanceEmailStatus: "sent",
          acceptanceEmailSentAt: new Date(),
          acceptanceEmailLastError: null,
        }).where(and(
          eq(customerOrders.id, orderId),
          eq(customerOrders.acceptanceEmailStatus, "sending"),
        ));
      } else {
        await db.update(customerOrders).set({
          completionEmailStatus: "sent",
          completionEmailSentAt: new Date(),
          completionEmailLastError: null,
        }).where(and(
          eq(customerOrders.id, orderId),
          eq(customerOrders.completionEmailStatus, "sending"),
        ));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : "email_delivery_failed";
      if (event === "accepted") {
        await db.update(customerOrders).set({
          acceptanceEmailStatus: "failed",
          acceptanceEmailLastError: message,
        }).where(and(
          eq(customerOrders.id, orderId),
          eq(customerOrders.acceptanceEmailStatus, "sending"),
        ));
      } else {
        await db.update(customerOrders).set({
          completionEmailStatus: "failed",
          completionEmailLastError: message,
        }).where(and(
          eq(customerOrders.id, orderId),
          eq(customerOrders.completionEmailStatus, "sending"),
        ));
      }
    }
  };

  router.post("/orders", async (req, res): Promise<void> => {
    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    const parsed = CreateCustomerOrderBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_order" });
      return;
    }
    if (parsed.data.website) {
      res.status(202).json({ status: "pending" });
      return;
    }

    const sessionSecret = process.env.SESSION_SECRET;
    if (!sessionSecret) {
      res.status(503).json({ error: "orders_unavailable" });
      return;
    }

    const customerName = parsed.data.customerName.trim();
    const customerPhone = parsed.data.customerPhone.trim();
    const customerEmail = parsed.data.customerEmail?.trim() ?? "";
    const phoneDigits = customerPhone.replace(/\D/g, "");
    const note = parsed.data.note.trim();
    const invalidName = customerName.length < 2 || customerName.length > 80 || SECRET_LIKE_INPUT.test(customerName);
    const invalidPhone = customerPhone.length > 0
      && (
        phoneDigits.length < 8
        || phoneDigits.length > 15
        || !/^\+?[0-9 ()-]{8,24}$/.test(customerPhone)
      );
    const invalidEmail = customerEmail.length > 254
      || (customerEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail));
    if (
      invalidName
      || invalidPhone
      || invalidEmail
      || SECRET_LIKE_INPUT.test(note)
      || !inputHasConsistentEstimate(parsed.data)
    ) {
      res.status(400).json({ error: "invalid_order" });
      return;
    }

    const trackingToken = randomBytes(32).toString("base64url");
    const trackingTokenHash = hashToken(trackingToken);
    const clientHash = clientFingerprint(req, sessionSecret);
    const reference = makeReference();
    const now = new Date();
    const cutoff = new Date(now.getTime() - HOUR_MS);

    try {
      const created = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${clientHash})::bigint)`);
        const [rate] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(customerOrders)
          .where(and(
            eq(customerOrders.clientHash, clientHash),
            gte(customerOrders.createdAt, cutoff),
          ));
        if (Number(rate?.count ?? 0) >= MAX_ORDER_REQUESTS_PER_HOUR) {
          return { limited: true as const };
        }

        const [order] = await tx
          .insert(customerOrders)
          .values({
            reference,
            customerName,
            customerPhone,
            customerEmail: customerEmail || null,
            customerLanguage: parsed.data.customerLanguage ?? "en",
            items: parsed.data.items,
            knownSubtotalDzd: parsed.data.knownSubtotalDzd,
            requestedTotalDzd: parsed.data.requestedTotalDzd,
            unpricedCount: parsed.data.unpricedCount,
            paymentMethod: parsed.data.paymentMethod,
            paymentTime: parsed.data.paymentTime,
            note: note || null,
            trackingTokenHash,
            clientHash,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        if (order) {
          await tx.insert(customerOrderStatusEvents).values({
            orderId: order.id,
            status: "pending",
            changedAt: now,
            changedBy: null,
          });
          await tx.insert(customerOrderNotifications).values({
            orderId: order.id,
            kind: "new_order",
            createdAt: now,
          });
        }
        return { limited: false as const, order };
      });

      if (created.limited) {
        res.status(429).json({ error: "too_many_orders" });
        return;
      }
      if (!created.order) {
        res.status(503).json({ error: "orders_unavailable" });
        return;
      }

      void pushNotifications.notifyNewOrder({
        id: created.order.id,
        reference: created.order.reference,
        customerName: created.order.customerName,
        items: created.order.items.map((item) => ({
          gameName: item.gameName,
          itemLabel: item.itemLabel,
          quantity: item.quantity,
        })),
      }).catch((error) => {
        req.log?.error({
          errorName: error instanceof Error ? error.name : typeof error,
        }, "Failed to send administrator new-order push notification");
      });

      res.setHeader("Cache-Control", "no-store");
      res.status(201).json(CreateCustomerOrderResponse.parse({
        id: created.order.id,
        reference: created.order.reference,
        status: created.order.status,
        trackingToken,
      }));
    } catch {
      req.log?.error("Failed to create customer order");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.get("/orders/:reference/status", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    const path = GetCustomerOrderStatusParams.safeParse({
      reference: typeof req.params.reference === "string" ? req.params.reference : "",
    });
    const header = GetCustomerOrderStatusHeader.safeParse({
      "X-Order-Access-Token": req.get("X-Order-Access-Token") ?? "",
    });
    if (!path.success || !header.success) {
      res.status(404).json({ error: "order_not_found" });
      return;
    }

    try {
      const [order] = await db
        .select({
          reference: customerOrders.reference,
          createdAt: customerOrders.createdAt,
          items: customerOrders.items,
          knownSubtotalDzd: customerOrders.knownSubtotalDzd,
          requestedTotalDzd: customerOrders.requestedTotalDzd,
          unpricedCount: customerOrders.unpricedCount,
          paymentMethod: customerOrders.paymentMethod,
          paymentTime: customerOrders.paymentTime,
          status: customerOrders.status,
          rejectionReason: customerOrders.rejectionReason,
          updatedAt: customerOrders.updatedAt,
        })
        .from(customerOrders)
        .where(and(
          eq(customerOrders.reference, path.data.reference),
          eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
        ))
        .limit(1);
      if (!order) {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      const [proof] = await db
        .select({ uploadedAt: customerOrderProofs.uploadedAt })
        .from(customerOrderProofs)
        .innerJoin(customerOrders, eq(customerOrderProofs.orderId, customerOrders.id))
        .where(and(
          eq(customerOrders.reference, path.data.reference),
          eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
        ))
        .limit(1);
      const events = await db
        .select({
          status: customerOrderStatusEvents.status,
          changedAt: customerOrderStatusEvents.changedAt,
        })
        .from(customerOrderStatusEvents)
        .innerJoin(customerOrders, eq(customerOrderStatusEvents.orderId, customerOrders.id))
        .where(and(
          eq(customerOrders.reference, path.data.reference),
          eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
        ))
        .orderBy(asc(customerOrderStatusEvents.changedAt));
      res.json(GetCustomerOrderStatusResponse.parse({
        ...order,
        rejectionReason: order.status === "rejected" ? order.rejectionReason : null,
        hasPaymentProof: Boolean(proof?.uploadedAt),
        statusHistory: events.length
          ? events
          : [{ status: order.status, changedAt: order.updatedAt }],
      }));
    } catch {
      req.log?.error("Failed to load customer order status");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.post("/orders/:reference/payment-proof/upload-url", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    const path = RequestCustomerOrderProofUploadParams.safeParse({ reference: req.params.reference });
    const header = RequestCustomerOrderProofUploadHeader.safeParse({
      "X-Order-Access-Token": req.get("X-Order-Access-Token") ?? "",
    });
    const body = RequestCustomerOrderProofUploadBody.safeParse(req.body);
    if (!path.success || !header.success || !body.success) {
      res.status(400).json({ error: "invalid_proof" });
      return;
    }
    const fileName = sanitizeProofFileName(body.data.name);
    if (
      !fileName
      || body.data.size > MAX_PROOF_BYTES
      || !proofMetadataIsValid(fileName, body.data.contentType)
    ) {
      res.status(400).json({ error: "invalid_proof" });
      return;
    }

    try {
      const [order] = await db.select({ id: customerOrders.id }).from(customerOrders).where(and(
        eq(customerOrders.reference, path.data.reference),
        eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
      )).limit(1);
      if (!order) {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      const [existing] = await db.select({
        objectPath: customerOrderProofs.objectPath,
        uploadedAt: customerOrderProofs.uploadedAt,
      })
        .from(customerOrderProofs)
        .where(eq(customerOrderProofs.orderId, order.id))
        .limit(1);
      if (existing?.uploadedAt) {
        res.status(409).json({ error: "proof_already_uploaded" });
        return;
      }

      const uploadURL = await paymentProofStorage.getObjectEntityUploadURL(existing?.objectPath);
      const objectPath = existing?.objectPath ?? paymentProofStorage.normalizeObjectEntityPath(uploadURL);
      if (!proofObjectPathSchema.safeParse(objectPath).success) {
        res.status(503).json({ error: "proof_storage_unavailable" });
        return;
      }
      const now = new Date();
      await db.insert(customerOrderProofs).values({
        orderId: order.id,
        objectPath,
        fileName,
        contentType: body.data.contentType,
        sizeBytes: body.data.size,
        uploadedAt: null,
        createdAt: now,
      }).onConflictDoUpdate({
        target: customerOrderProofs.orderId,
        set: {
          objectPath,
          fileName,
          contentType: body.data.contentType,
          sizeBytes: body.data.size,
          uploadedAt: null,
          createdAt: now,
        },
      });
      res.json(RequestCustomerOrderProofUploadResponse.parse({ uploadURL, objectPath }));
    } catch {
      req.log?.error("Failed to prepare private order receipt upload");
      res.status(503).json({ error: "proof_storage_unavailable" });
    }
  });

  router.post("/orders/:reference/payment-proof/complete", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }
    const path = CompleteCustomerOrderProofUploadParams.safeParse({ reference: req.params.reference });
    const header = CompleteCustomerOrderProofUploadHeader.safeParse({
      "X-Order-Access-Token": req.get("X-Order-Access-Token") ?? "",
    });
    if (!path.success || !header.success) {
      res.status(404).json({ error: "order_not_found" });
      return;
    }

    try {
      const [proof] = await db.select({
        id: customerOrderProofs.id,
        objectPath: customerOrderProofs.objectPath,
        fileName: customerOrderProofs.fileName,
        contentType: customerOrderProofs.contentType,
        sizeBytes: customerOrderProofs.sizeBytes,
        uploadedAt: customerOrderProofs.uploadedAt,
      })
        .from(customerOrderProofs)
        .innerJoin(customerOrders, eq(customerOrderProofs.orderId, customerOrders.id))
        .where(and(
          eq(customerOrders.reference, path.data.reference),
          eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
        ))
        .limit(1);
      if (!proof || !proofObjectPathSchema.safeParse(proof.objectPath).success) {
        res.status(404).json({ error: "proof_not_found" });
        return;
      }
      if (proof.uploadedAt) {
        res.json(CompleteCustomerOrderProofUploadResponse.parse({
          uploaded: true,
          fileName: proof.fileName,
          contentType: proof.contentType,
          sizeBytes: proof.sizeBytes,
        }));
        return;
      }

      const headURL = await paymentProofStorage.getObjectEntitySignedURL(proof.objectPath, "HEAD");
      const headResponse = await fetch(headURL, {
        method: "HEAD",
        signal: AbortSignal.timeout(30_000),
      });
      if (headResponse.status === 404) throw new ObjectNotFoundError();
      if (!headResponse.ok) throw new Error("Unable to inspect uploaded proof");
      const actualSize = Number(headResponse.headers.get("content-length"));
      if (!Number.isSafeInteger(actualSize) || actualSize !== proof.sizeBytes || actualSize > MAX_PROOF_BYTES) {
        await paymentProofStorage.deleteObjectEntity(proof.objectPath).catch(() => undefined);
        res.status(actualSize > MAX_PROOF_BYTES ? 413 : 400).json({ error: "invalid_proof_size" });
        return;
      }
      const getURL = await paymentProofStorage.getObjectEntitySignedURL(proof.objectPath, "GET");
      const contentResponse = await fetch(getURL, {
        headers: { Range: "bytes=0-15" },
        signal: AbortSignal.timeout(30_000),
      });
      if (contentResponse.status === 404) throw new ObjectNotFoundError();
      if (!contentResponse.ok) throw new Error("Unable to inspect uploaded proof content");
      const headerBytes = new Uint8Array(await contentResponse.arrayBuffer());
      if (!isPaymentProofContentValid(proof.contentType, headerBytes)) {
        await paymentProofStorage.deleteObjectEntity(proof.objectPath).catch(() => undefined);
        res.status(415).json({ error: "unsupported_proof_content" });
        return;
      }

      const uploadedAt = new Date();
      const [updated] = await db.update(customerOrderProofs)
        .set({ uploadedAt })
        .where(and(eq(customerOrderProofs.id, proof.id), isNull(customerOrderProofs.uploadedAt)))
        .returning({ uploadedAt: customerOrderProofs.uploadedAt });
      res.json(CompleteCustomerOrderProofUploadResponse.parse({
        uploaded: true,
        fileName: proof.fileName,
        contentType: proof.contentType,
        sizeBytes: proof.sizeBytes,
        uploadedAt: updated?.uploadedAt ?? uploadedAt,
      }));
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res.status(404).json({ error: "proof_not_found" });
        return;
      }
      req.log?.error({
        errorName: error instanceof Error ? error.name : typeof error,
        errorCode: error && typeof error === "object" && "code" in error ? error.code : undefined,
      }, "Failed to verify private order receipt");
      res.status(503).json({ error: "proof_storage_unavailable" });
    }
  });

  router.get("/order-payment-methods", async (_req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      res.json(GetOrderPaymentMethodsResponse.parse({ methods: await getOrderPaymentSettings() }));
    } catch {
      res.status(503).json({ error: "payment_settings_unavailable" });
    }
  });

  router.use("/admin", adminGuard);

  router.get("/admin/order-payment-methods", async (_req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      res.json(GetAdminOrderPaymentMethodsResponse.parse({ methods: await getOrderPaymentSettings() }));
    } catch {
      res.status(503).json({ error: "payment_settings_unavailable" });
    }
  });

  router.put("/admin/order-payment-methods/:method", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const path = UpdateAdminOrderPaymentMethodParams.safeParse({ method: req.params.method });
    const body = UpdateAdminOrderPaymentMethodBody.safeParse(req.body);
    if (!path.success || !body.success) {
      res.status(400).json({ error: "invalid_payment_settings" });
      return;
    }
    if (path.data.method === "binance") {
      res.status(403).json({ error: "payment_method_read_only" });
      return;
    }
    try {
      await ensureOrderPaymentSettings();
      const now = new Date();
      const [setting] = await db.insert(customerOrderPaymentSettings).values({
        method: path.data.method,
        accountDetails: body.data.accountDetails.trim(),
        instructions: body.data.instructions.trim(),
        updatedBy: res.locals.storeAdminUserId ?? null,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: customerOrderPaymentSettings.method,
        set: {
          accountDetails: body.data.accountDetails.trim(),
          instructions: body.data.instructions.trim(),
          updatedBy: res.locals.storeAdminUserId ?? null,
          updatedAt: now,
        },
      }).returning();
      if (!setting) {
        res.status(503).json({ error: "payment_settings_unavailable" });
        return;
      }
      res.json(UpdateAdminOrderPaymentMethodResponse.parse({
        method: setting.method,
        accountDetails: setting.accountDetails,
        instructions: setting.instructions,
        editable: true,
        updatedAt: setting.updatedAt,
      }));
    } catch {
      res.status(503).json({ error: "payment_settings_unavailable" });
    }
  });

  router.get("/admin/order-notifications", async (_req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const [unread] = await db.select({
        count: sql<number>`count(*)::int`,
      }).from(customerOrderNotifications).where(isNull(customerOrderNotifications.readAt));
      const notifications = await db.select({
        id: customerOrderNotifications.id,
        reference: customerOrders.reference,
        customerName: customerOrders.customerName,
        items: customerOrders.items,
        paymentMethod: customerOrders.paymentMethod,
        requestedTotalDzd: customerOrders.requestedTotalDzd,
        createdAt: customerOrderNotifications.createdAt,
        readAt: customerOrderNotifications.readAt,
      }).from(customerOrderNotifications)
        .innerJoin(customerOrders, eq(customerOrderNotifications.orderId, customerOrders.id))
        .orderBy(desc(customerOrderNotifications.createdAt));
      res.json(GetAdminOrderNotificationsResponse.parse({
        unreadCount: Number(unread?.count ?? 0),
        notifications,
      }));
    } catch {
      res.status(503).json({ error: "notifications_unavailable" });
    }
  });

  router.patch("/admin/order-notifications/:id/read", async (req, res): Promise<void> => {
    const path = MarkAdminOrderNotificationReadParams.safeParse({ id: req.params.id });
    if (!path.success) {
      res.status(400).json({ error: "invalid_notification" });
      return;
    }
    try {
      const now = new Date();
      const [updated] = await db.update(customerOrderNotifications)
        .set({ readAt: now })
        .where(and(
          eq(customerOrderNotifications.id, path.data.id),
          isNull(customerOrderNotifications.readAt),
        ))
        .returning({ id: customerOrderNotifications.id, readAt: customerOrderNotifications.readAt });
      const [existing] = updated
        ? [updated]
        : await db.select({
          id: customerOrderNotifications.id,
          readAt: customerOrderNotifications.readAt,
        }).from(customerOrderNotifications)
          .where(eq(customerOrderNotifications.id, path.data.id))
          .limit(1);
      if (!existing?.readAt) {
        res.status(404).json({ error: "notification_not_found" });
        return;
      }
      res.json(MarkAdminOrderNotificationReadResponse.parse(existing));
    } catch {
      res.status(503).json({ error: "notifications_unavailable" });
    }
  });

  router.get("/admin/orders/:id/payment-proof", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    const path = DownloadAdminOrderPaymentProofParams.safeParse({ id: req.params.id });
    if (!path.success) {
      res.status(404).json({ error: "proof_not_found" });
      return;
    }
    try {
      const [proof] = await db.select({
        objectPath: customerOrderProofs.objectPath,
        fileName: customerOrderProofs.fileName,
        contentType: customerOrderProofs.contentType,
        sizeBytes: customerOrderProofs.sizeBytes,
        uploadedAt: customerOrderProofs.uploadedAt,
      }).from(customerOrderProofs)
        .where(eq(customerOrderProofs.orderId, path.data.id))
        .limit(1);
      if (!proof?.uploadedAt || !proofObjectPathSchema.safeParse(proof.objectPath).success) {
        res.status(404).json({ error: "proof_not_found" });
        return;
      }
      const downloadURL = await paymentProofStorage.getObjectEntitySignedURL(proof.objectPath, "GET");
      const upstream = await fetch(downloadURL, { signal: AbortSignal.timeout(30_000) });
      if (upstream.status === 404) throw new ObjectNotFoundError();
      const actualSize = Number(upstream.headers.get("content-length"));
      if (!upstream.ok || !upstream.body || actualSize !== proof.sizeBytes) {
        res.status(503).json({ error: "proof_unavailable" });
        return;
      }
      res.set({
        "Content-Type": proof.contentType,
        "Content-Length": String(proof.sizeBytes),
        "Content-Disposition": `attachment; filename="payment-receipt"; filename*=UTF-8''${encodeURIComponent(proof.fileName)}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      });
      const stream = Readable.fromWeb(upstream.body);
      stream.on("error", () => {
        if (!res.headersSent) res.status(503).json({ error: "proof_unavailable" });
        else res.destroy();
      });
      stream.pipe(res);
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res.status(404).json({ error: "proof_not_found" });
        return;
      }
      res.status(503).json({ error: "proof_unavailable" });
    }
  });

  router.get("/admin/orders/summary", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const [aggregate] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(customerOrders);
      res.json(GetAdminOrderSummaryResponse.parse({ totalOrders: Number(aggregate?.count ?? 0) }));
    } catch {
      req.log?.error("Failed to load customer order count");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.get("/admin/order-email-settings", (_req, res): void => {
    res.setHeader("Cache-Control", "no-store");
    res.json(GetAdminOrderEmailSettingsResponse.parse({
      enabled: isOrderEmailDeliveryEnabled(),
    }));
  });

  router.get("/admin/push-notifications", async (_req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const settings = await getAdminPushSettings(res.locals.storeAdminUserId as string);
      res.json(GetAdminPushNotificationSettingsResponse.parse(settings));
    } catch {
      res.status(503).json({ error: "push_configuration_unavailable" });
    }
  });

  router.post("/admin/push-notifications/subscription-status", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const body = GetAdminPushSubscriptionStatusBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "invalid_push_endpoint" });
      return;
    }
    try {
      res.json(GetAdminPushSubscriptionStatusResponse.parse({
        subscribed: await getAdminPushSubscriptionStatus(
          res.locals.storeAdminUserId as string,
          body.data.endpoint,
        ),
      }));
    } catch {
      res.status(503).json({ error: "push_subscription_unavailable" });
    }
  });

  router.post("/admin/push-notifications/subscriptions", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const body = SaveAdminPushSubscriptionBody.safeParse(req.body);
    if (!body.success || !body.data.endpoint.startsWith("https://")) {
      res.status(400).json({ error: "invalid_push_subscription" });
      return;
    }
    try {
      await saveAdminPushSubscription(
        res.locals.storeAdminUserId as string,
        {
          endpoint: body.data.endpoint,
          keys: body.data.keys,
          expirationTime: body.data.expirationTime,
        },
        body.data.userAgent || req.get("user-agent") || null,
      );
      res.json(SaveAdminPushSubscriptionResponse.parse({ subscribed: true }));
    } catch {
      res.status(503).json({ error: "push_subscription_unavailable" });
    }
  });

  router.delete("/admin/push-notifications/subscriptions", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const body = DeleteAdminPushSubscriptionBody.safeParse(req.body);
    if (!body.success || !body.data.endpoint.startsWith("https://")) {
      res.status(400).json({ error: "invalid_push_endpoint" });
      return;
    }
    try {
      await deleteAdminPushSubscription(res.locals.storeAdminUserId as string, body.data.endpoint);
      res.json(DeleteAdminPushSubscriptionResponse.parse({ subscribed: false }));
    } catch {
      res.status(503).json({ error: "push_subscription_unavailable" });
    }
  });

  router.post("/admin/push-notifications/test", async (_req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const result = await pushNotifications.sendTest(res.locals.storeAdminUserId as string);
      if (result.pushServiceAccepted === 0) {
        res.status(result.removedExpired > 0 ? 409 : 503).json({
          error: result.removedExpired > 0 ? "no_active_push_subscriptions" : "push_test_delivery_failed",
        });
        return;
      }
      res.json(SendAdminPushTestResponse.parse({
        pushServiceAccepted: result.pushServiceAccepted,
        removedExpired: result.removedExpired,
      }));
    } catch {
      res.status(503).json({ error: "push_test_unavailable" });
    }
  });

  router.get("/admin/orders", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const query = GetAdminOrdersQueryParams.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: "invalid_query" });
      return;
    }

    const { page, status } = query.data;
    const search = query.data.search?.trim();
    const escapedSearch = search?.replace(/[\\%_]/g, "\\$&");
    const filters = [
      ...(status ? [eq(customerOrders.status, status)] : []),
      ...(escapedSearch ? [ilike(customerOrders.reference, `%${escapedSearch}%`)] : []),
    ];
    const filter = filters.length ? and(...filters) : undefined;
    const offset = (page - 1) * ADMIN_PAGE_SIZE;

    try {
      const [allOrdersCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(customerOrders);
      const [filteredCount] = filter
        ? await db
          .select({ count: sql<number>`count(*)::int` })
          .from(customerOrders)
          .where(filter)
        : [allOrdersCount];
      const rows = filter
        ? await db
          .select()
          .from(customerOrders)
          .where(filter)
          .orderBy(desc(customerOrders.createdAt))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset)
        : await db
          .select()
          .from(customerOrders)
          .orderBy(desc(customerOrders.createdAt))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset);
      const events = rows.length
        ? await db
          .select()
          .from(customerOrderStatusEvents)
          .where(inArray(customerOrderStatusEvents.orderId, rows.map((order) => order.id)))
          .orderBy(asc(customerOrderStatusEvents.changedAt))
        : [];
      const proofs = rows.length
        ? await db.select({
          orderId: customerOrderProofs.orderId,
          fileName: customerOrderProofs.fileName,
          sizeBytes: customerOrderProofs.sizeBytes,
          uploadedAt: customerOrderProofs.uploadedAt,
        }).from(customerOrderProofs)
          .where(inArray(customerOrderProofs.orderId, rows.map((order) => order.id)))
        : [];
      const histories = statusHistoryByOrder(rows.map((order) => order.id), events);
      const proofsByOrder = new Map(proofs.map((proof) => [proof.orderId, proof]));
      const filteredTotal = Number(filteredCount?.count ?? 0);

      res.json(GetAdminOrdersResponse.parse({
        totalOrders: Number(allOrdersCount?.count ?? 0),
        page,
        pageSize: ADMIN_PAGE_SIZE,
        totalPages: Math.max(1, Math.ceil(filteredTotal / ADMIN_PAGE_SIZE)),
        orders: rows.map((order) => {
          const history = histories.get(order.id) ?? [];
          return responseAdminOrder(
            order,
            history.length ? history : currentStatusFallback(order),
            proofsByOrder.get(order.id) ?? null,
          );
        }),
      }));
    } catch {
      req.log?.error("Failed to load customer orders");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.patch("/admin/orders/:id", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const path = UpdateAdminOrderStatusParams.safeParse({ id: req.params.id });
    const body = UpdateAdminOrderStatusBody.safeParse(req.body);
    if (!path.success || !body.success) {
      res.status(400).json({ error: "invalid_order_update" });
      return;
    }

    try {
      const updated = await db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(customerOrders)
          .where(eq(customerOrders.id, path.data.id))
          .for("update")
          .limit(1);
        if (!current) return { kind: "not_found" as const };
        if (current.status !== body.data.status && !canTransitionOrderStatus(current.status, body.data.status)) {
          return { kind: "invalid_transition" as const };
        }
        const [existingHistory] = await tx
          .select({ id: customerOrderStatusEvents.id })
          .from(customerOrderStatusEvents)
          .where(eq(customerOrderStatusEvents.orderId, current.id))
          .limit(1);
        if (!existingHistory) {
          await tx.insert(customerOrderStatusEvents).values({
            orderId: current.id,
            status: current.status,
            changedAt: current.updatedAt,
            changedBy: current.statusUpdatedBy,
          });
        }

        let order = current;
        const statusChanged = current.status !== body.data.status;
        const rejectionReason = body.data.rejectionReason === undefined
          ? current.rejectionReason
          : body.data.rejectionReason?.trim() || null;
        if (statusChanged || rejectionReason !== current.rejectionReason) {
          const now = new Date();
          const [saved] = await tx
            .update(customerOrders)
            .set({
              status: body.data.status,
              rejectionReason,
              updatedAt: now,
              statusUpdatedBy: res.locals.storeAdminUserId ?? null,
            })
            .where(eq(customerOrders.id, path.data.id))
            .returning();
          if (!saved) return { kind: "not_found" as const };
          order = saved;
          if (statusChanged) {
            await tx.insert(customerOrderStatusEvents).values({
              orderId: order.id,
              status: body.data.status,
              changedAt: now,
              changedBy: res.locals.storeAdminUserId ?? null,
            });
          }
        }
        const history = await tx
          .select({
            status: customerOrderStatusEvents.status,
            changedAt: customerOrderStatusEvents.changedAt,
          })
          .from(customerOrderStatusEvents)
          .where(eq(customerOrderStatusEvents.orderId, order.id))
          .orderBy(asc(customerOrderStatusEvents.changedAt));
        return {
          kind: "updated" as const,
          order,
          history,
          transitionedToAccepted: current.status !== "accepted" && order.status === "accepted",
          transitionedToCompleted: current.status !== "completed" && order.status === "completed",
        };
      });

      if (updated.kind === "not_found") {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      if (updated.kind === "invalid_transition") {
        res.status(409).json({ error: "invalid_status_transition" });
        return;
      }
      if (updated.transitionedToAccepted) {
        try {
          await processOrderEmail(updated.order.id, "accepted");
        } catch {
          req.log?.error("Failed to update accepted email delivery status");
        }
      }
      if (updated.transitionedToCompleted) {
        try {
          await processOrderEmail(updated.order.id, "completed");
        } catch {
          req.log?.error("Failed to update completion email delivery status");
        }
      }
      const [latestOrder] = await db.select().from(customerOrders)
        .where(eq(customerOrders.id, updated.order.id))
        .limit(1);
      const responseRecord = latestOrder ?? updated.order;
      const history = updated.history.length
        ? updated.history
        : currentStatusFallback(responseRecord);
      const [proof] = await db.select({
        fileName: customerOrderProofs.fileName,
        sizeBytes: customerOrderProofs.sizeBytes,
        uploadedAt: customerOrderProofs.uploadedAt,
      }).from(customerOrderProofs)
        .where(eq(customerOrderProofs.orderId, responseRecord.id))
        .limit(1);
      res.json(UpdateAdminOrderStatusResponse.parse({
        order: responseAdminOrder(responseRecord, history, proof ?? null),
      }));
    } catch {
      req.log?.error("Failed to update customer order status");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.post("/admin/orders/:id/email/retry", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const path = RetryAdminOrderEmailParams.safeParse({ id: req.params.id });
    const body = RetryAdminOrderEmailBody.safeParse(req.body);
    if (!path.success || !body.success) {
      res.status(400).json({ error: "invalid_order" });
      return;
    }
    try {
      const [current] = await db.select().from(customerOrders)
        .where(eq(customerOrders.id, path.data.id))
        .limit(1);
      if (!current) {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      const event = body.data.event;
      const currentEmailStatus = event === "accepted"
        ? current.acceptanceEmailStatus
        : current.completionEmailStatus;
      const statusReached = event === "accepted"
        ? ["accepted", "processing", "completed"].includes(current.status)
        : current.status === "completed";
      if (!statusReached) {
        res.status(409).json({ error: "order_status_not_reached" });
        return;
      }
      const attemptedAt = event === "accepted"
        ? current.acceptanceEmailAttemptedAt
        : current.completionEmailAttemptedAt;
      const staleSending = currentEmailStatus === "sending"
        && attemptedAt
        && attemptedAt.getTime() < Date.now() - 10 * 60 * 1000;
      if (currentEmailStatus === "sending" && !staleSending) {
        res.status(409).json({ error: "order_email_already_sending" });
        return;
      }
      if (currentEmailStatus === "sent" || currentEmailStatus === "skipped" || currentEmailStatus === "not_started") {
        res.status(409).json({ error: "order_email_not_retryable" });
        return;
      }
      await processOrderEmail(current.id, event);
      const [order] = await db.select().from(customerOrders)
        .where(eq(customerOrders.id, current.id))
        .limit(1);
      if (!order) {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      const events = await db.select({
        status: customerOrderStatusEvents.status,
        changedAt: customerOrderStatusEvents.changedAt,
      }).from(customerOrderStatusEvents)
        .where(eq(customerOrderStatusEvents.orderId, order.id))
        .orderBy(asc(customerOrderStatusEvents.changedAt));
      const [proof] = await db.select({
        fileName: customerOrderProofs.fileName,
        sizeBytes: customerOrderProofs.sizeBytes,
        uploadedAt: customerOrderProofs.uploadedAt,
      }).from(customerOrderProofs)
        .where(eq(customerOrderProofs.orderId, order.id))
        .limit(1);
      res.json(UpdateAdminOrderStatusResponse.parse({
        order: responseAdminOrder(order, events.length ? events : currentStatusFallback(order), proof ?? null),
      }));
    } catch {
      req.log?.error("Failed to retry customer status email");
      res.status(503).json({ error: "order_email_retry_unavailable" });
    }
  });

  return router;
}

export default createOrdersRouter();
