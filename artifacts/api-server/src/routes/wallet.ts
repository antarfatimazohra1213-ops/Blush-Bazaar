import { createHash } from "node:crypto";
import express, { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { getAuth } from "@clerk/express";
import { and, desc, eq, gte, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@workspace/db";
import {
  walletAccounts,
  walletNotifications,
  walletOrderPayments,
  walletPaymentMethodSettings,
  walletRefunds,
  walletTopUps,
  walletTransactions,
} from "@workspace/db/schema";
import { getStoreClerkClient, requireStoreAdmin, sameOrigin } from "../middlewares/storeAdmin";
import {
  approveOrderPayment,
  approveRefund,
  approveTopUp,
  createTopUpRequest,
  ensureWalletAccount,
  isUniqueViolation,
  MAX_WALLET_AMOUNT_DZD,
  normalizeReference,
  parseWalletAmount,
  rejectOrderPayment,
  rejectRefund,
  rejectTopUp,
  WalletOperationError,
} from "../lib/wallet-ledger";

function userIdForResponse(res: Response): string {
  return String(res.locals.walletUserId || "");
}

export function customerWalletOwnerFilter(res: Response, column: AnyPgColumn) {
  return eq(column, userIdForResponse(res));
}

type PaymentMethodSettingsInput = {
  method: "baridimob" | "ccp" | "binance";
  enabled: boolean;
  instructions: string;
  complianceConfirmed: boolean;
  updatedBy: string;
  complianceConfirmedBy: string | null;
  complianceConfirmedAt: Date | null;
};

type WalletRouterDependencies = {
  savePaymentMethodSettings?: (settings: PaymentMethodSettingsInput) => Promise<unknown>;
};

const METHOD_NAMES = ["baridimob", "ccp", "binance"] as const;
const MIN_PAYMENT_INSTRUCTIONS_LENGTH = 8;
const methodSchema = z.enum(METHOD_NAMES);
const amountSchema = z.string().regex(/^[1-9]\d{0,13}$/).refine(
  (value) => BigInt(value) <= MAX_WALLET_AMOUNT_DZD,
);

export const newTopUpSchema = z.object({
  amountDzd: amountSchema,
  method: methodSchema,
  paymentReference: z.string().trim().max(120).optional().default("")
    .refine((value) => value.length === 0 || value.length >= 2),
}).strict();

type PaymentMethodAvailabilityRow = {
  method: (typeof METHOD_NAMES)[number];
  enabled: boolean;
  instructions: string;
  complianceConfirmedAt: Date | null;
};

function isPaymentMethodReady(row: Pick<PaymentMethodAvailabilityRow, "enabled" | "instructions" | "complianceConfirmedAt">): boolean {
  return row.enabled &&
    Boolean(row.complianceConfirmedAt) &&
    row.instructions.trim().length >= MIN_PAYMENT_INSTRUCTIONS_LENGTH;
}

export function customerAvailablePaymentMethods(rows: PaymentMethodAvailabilityRow[]) {
  return rows.filter(isPaymentMethodReady).map(({ method, instructions }) => ({
    method,
    enabled: true,
    instructions: instructions.trim(),
  }));
}

export function createWalletRouter(
  adminGuard: typeof requireStoreAdmin = requireStoreAdmin,
  dependencies: WalletRouterDependencies = {},
): IRouter {
const router: IRouter = Router();
const PROOF_LIMIT_BYTES = 2 * 1024 * 1024;
const referenceSchema = z.string().trim().min(2).max(120);
const savePaymentMethodSettings = dependencies.savePaymentMethodSettings ?? (async (
  settings: PaymentMethodSettingsInput,
) => {
  const now = new Date();
  const [saved] = await db.insert(walletPaymentMethodSettings).values({
    method: settings.method,
    enabled: settings.enabled,
    instructions: settings.instructions,
    complianceConfirmedAt: settings.complianceConfirmedAt,
    complianceConfirmedBy: settings.complianceConfirmedBy,
    updatedBy: settings.updatedBy,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: walletPaymentMethodSettings.method,
    set: {
      enabled: settings.enabled,
      instructions: settings.instructions,
      complianceConfirmedAt: settings.complianceConfirmedAt,
      complianceConfirmedBy: settings.complianceConfirmedBy,
      updatedBy: settings.updatedBy,
      updatedAt: now,
    },
  }).returning({
    method: walletPaymentMethodSettings.method,
    enabled: walletPaymentMethodSettings.enabled,
    instructions: walletPaymentMethodSettings.instructions,
    complianceConfirmedAt: walletPaymentMethodSettings.complianceConfirmedAt,
    updatedAt: walletPaymentMethodSettings.updatedAt,
  });
  return saved;
});

const orderPaymentSchema = z.object({
  amountDzd: amountSchema,
  orderReference: referenceSchema,
}).strict();

const refundSchema = z.object({
  customerEmail: z.string().trim().email().max(320),
  amountDzd: amountSchema,
  orderReference: referenceSchema,
  reason: z.string().trim().max(500).optional().default(""),
}).strict();

const moderationSchema = z.object({
  adminNote: z.string().trim().max(500).optional().default(""),
}).strict();

const topUpApprovalSchema = moderationSchema.extend({
  creditedAmountDzd: amountSchema,
}).strict();

function requireWalletUser(req: Request, res: Response, next: NextFunction): void {
  if (!sameOrigin(req)) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  res.locals.walletUserId = userId;
  next();
}

function operationError(res: Response, error: unknown): boolean {
  if (error instanceof WalletOperationError) {
    res.status(error.statusCode).json({ error: error.code });
    return true;
  }
  return false;
}

function normalizePaymentReference(value: string) {
  return normalizeReference(value);
}

function proofMime(data: Buffer, contentType: string) {
  if (contentType === "image/jpeg" && data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return contentType;
  if (
    contentType === "image/png" &&
    data.length >= 8 &&
    data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return contentType;
  return null;
}

function sendPrivateProof(res: Response, data: Buffer | null, mimeType: string | null) {
  if (!data || !mimeType) {
    res.status(404).json({ error: "proof_not_found" });
    return;
  }
  res.set({
    "Content-Type": mimeType,
    "Content-Length": String(data.length),
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  res.status(200).send(data);
}

const availableMethodSettings = async () => {
  const rows = await db.select().from(walletPaymentMethodSettings);
  const byMethod = new Map(rows.map((row) => [row.method, row]));
  return METHOD_NAMES.map((method) => {
    const row = byMethod.get(method);
    return {
      method,
      enabled: row?.enabled ?? false,
      instructions: row?.instructions ?? "",
      complianceConfirmedAt: row?.complianceConfirmedAt?.toISOString() ?? null,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  });
};

router.use("/wallet", requireWalletUser);
router.use("/admin/wallet", adminGuard);

router.get("/wallet", async (_req, res): Promise<void> => {
  try {
    const userId = userIdForResponse(res);
    const account = await ensureWalletAccount(userId);
    const [topUps, refunds, payments, transactions, notifications, methodRows] = await Promise.all([
      db.select({
        id: walletTopUps.id,
        amountDzd: walletTopUps.amountDzd,
        creditedAmountDzd: walletTopUps.creditedAmountDzd,
        requestReference: walletTopUps.requestReference,
        method: walletTopUps.method,
        paymentReference: walletTopUps.paymentReference,
        status: walletTopUps.status,
        hasProof: sql<boolean>`${walletTopUps.proofMimeType} IS NOT NULL`,
        createdAt: walletTopUps.createdAt,
        submittedAt: walletTopUps.submittedAt,
        reviewedAt: walletTopUps.reviewedAt,
      }).from(walletTopUps).where(customerWalletOwnerFilter(res, walletTopUps.clerkUserId)).orderBy(desc(walletTopUps.createdAt)),
      db.select({
        id: walletRefunds.id,
        amountDzd: walletRefunds.amountDzd,
        orderReference: walletRefunds.orderReference,
        reason: walletRefunds.reason,
        status: walletRefunds.status,
        createdAt: walletRefunds.createdAt,
        reviewedAt: walletRefunds.reviewedAt,
      }).from(walletRefunds).where(customerWalletOwnerFilter(res, walletRefunds.clerkUserId)).orderBy(desc(walletRefunds.createdAt)).limit(30),
      db.select({
        id: walletOrderPayments.id,
        amountDzd: walletOrderPayments.amountDzd,
        orderReference: walletOrderPayments.orderReference,
        status: walletOrderPayments.status,
        createdAt: walletOrderPayments.createdAt,
        reviewedAt: walletOrderPayments.reviewedAt,
      }).from(walletOrderPayments).where(customerWalletOwnerFilter(res, walletOrderPayments.clerkUserId)).orderBy(desc(walletOrderPayments.createdAt)).limit(30),
      db.select({
        id: walletTransactions.id,
        kind: walletTransactions.kind,
        direction: walletTransactions.direction,
        amountDzd: walletTransactions.amountDzd,
        balanceAfterDzd: walletTransactions.balanceAfterDzd,
        referenceType: walletTransactions.referenceType,
        referenceId: walletTransactions.referenceId,
        referenceLabel: walletTransactions.referenceLabel,
        paymentMethod: walletTransactions.paymentMethod,
        memo: walletTransactions.memo,
        createdAt: walletTransactions.createdAt,
      }).from(walletTransactions).where(customerWalletOwnerFilter(res, walletTransactions.clerkUserId)).orderBy(desc(walletTransactions.createdAt)).limit(100),
      db.select({
        id: walletNotifications.id,
        type: walletNotifications.type,
        referenceId: walletNotifications.referenceId,
        amountDzd: walletNotifications.amountDzd,
        referenceLabel: walletNotifications.referenceLabel,
        createdAt: walletNotifications.createdAt,
        readAt: walletNotifications.readAt,
      }).from(walletNotifications).where(customerWalletOwnerFilter(res, walletNotifications.clerkUserId)).orderBy(desc(walletNotifications.createdAt)).limit(30),
      db.select({
        method: walletPaymentMethodSettings.method,
        enabled: walletPaymentMethodSettings.enabled,
        instructions: walletPaymentMethodSettings.instructions,
        complianceConfirmedAt: walletPaymentMethodSettings.complianceConfirmedAt,
      }).from(walletPaymentMethodSettings),
    ]);

    res.json({
      balanceDzd: account.balanceDzd,
      topUps,
      refunds,
      orderPayments: payments,
      transactions: transactions.map((transaction) => ({ ...transaction, status: "completed" as const })),
      notifications,
      paymentMethods: customerAvailablePaymentMethods(methodRows),
    });
  } catch (error) {
    if (operationError(res, error)) return;
    res.status(503).json({ error: "wallet_unavailable" });
  }
});

router.post("/wallet/top-ups", async (req, res): Promise<void> => {
  const parsed = newTopUpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_top_up" });
    return;
  }
  const userId = userIdForResponse(res);
  const normalizedPaymentReference = normalizePaymentReference(parsed.data.paymentReference);
  const paymentReference = normalizedPaymentReference.length ? normalizedPaymentReference : null;

  try {
    const [settings] = await db.select()
      .from(walletPaymentMethodSettings)
      .where(eq(walletPaymentMethodSettings.method, parsed.data.method))
      .limit(1);
    if (!settings || !isPaymentMethodReady(settings)) {
      res.status(409).json({ error: "payment_method_unavailable" });
      return;
    }
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [recent] = await db.select({ count: sql<number>`count(*)::int` })
      .from(walletTopUps)
      .where(and(
        customerWalletOwnerFilter(res, walletTopUps.clerkUserId),
        inArray(walletTopUps.status, ["awaiting_proof", "pending"]),
        gte(walletTopUps.createdAt, since),
      ));
    if (Number(recent?.count ?? 0) >= 5) {
      res.status(429).json({ error: "too_many_top_up_requests" });
      return;
    }
    const account = await ensureWalletAccount(userId);
    const request = await createTopUpRequest({
      walletId: account.id,
      clerkUserId: userId,
      amountDzd: parsed.data.amountDzd,
      method: parsed.data.method,
      paymentReference,
    });
    res.status(201).json(request);
  } catch (error) {
    if (operationError(res, error)) return;
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "duplicate_payment_reference" });
      return;
    }
    res.status(503).json({ error: "wallet_unavailable" });
  }
});

router.put(
  "/wallet/top-ups/:id/proof",
  express.raw({ type: ["image/jpeg", "image/png"], limit: PROOF_LIMIT_BYTES }),
  async (req, res): Promise<void> => {
    const parsedId = z.string().uuid().safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({ error: "invalid_request_id" });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0 || req.body.length > PROOF_LIMIT_BYTES) {
      res.status(400).json({ error: "invalid_proof_file" });
      return;
    }
    const contentType = (req.get("content-type") || "").split(";")[0]?.trim().toLowerCase() ?? "";
    const mimeType = proofMime(req.body, contentType);
    if (!mimeType) {
      res.status(415).json({ error: "proof_must_be_jpeg_or_png" });
      return;
    }

    try {
      const proofSha256 = createHash("sha256").update(req.body).digest("hex");
      const [updated] = await db.update(walletTopUps).set({
        proofData: req.body,
        proofMimeType: mimeType,
        proofSha256,
        status: "pending",
        submittedAt: new Date(),
      }).where(and(
        eq(walletTopUps.id, parsedId.data),
        customerWalletOwnerFilter(res, walletTopUps.clerkUserId),
        or(
          eq(walletTopUps.status, "awaiting_proof"),
          eq(walletTopUps.status, "pending"),
        ),
        isNull(walletTopUps.proofData),
      )).returning({ id: walletTopUps.id, status: walletTopUps.status });
      if (!updated) {
        res.status(404).json({ error: "top_up_not_waiting_for_proof" });
        return;
      }
      res.status(200).json(updated);
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: "duplicate_proof" });
        return;
      }
      res.status(503).json({ error: "proof_storage_unavailable" });
    }
  },
);

router.get("/wallet/top-ups/:id/proof", async (req, res): Promise<void> => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "invalid_request_id" });
    return;
  }
  try {
    const [row] = await db.select({
      proofData: walletTopUps.proofData,
      proofMimeType: walletTopUps.proofMimeType,
    }).from(walletTopUps).where(and(
      eq(walletTopUps.id, parsedId.data),
      customerWalletOwnerFilter(res, walletTopUps.clerkUserId),
    )).limit(1);
    if (!row) {
      res.status(404).json({ error: "proof_not_found" });
      return;
    }
    sendPrivateProof(res, row.proofData, row.proofMimeType);
  } catch {
    res.status(503).json({ error: "proof_unavailable" });
  }
});

router.post("/wallet/order-payments", async (req, res): Promise<void> => {
  const parsed = orderPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_order_payment" });
    return;
  }
  const userId = userIdForResponse(res);
  const orderReference = normalizeReference(parsed.data.orderReference);
  if (orderReference.length < 2) {
    res.status(400).json({ error: "invalid_order_reference" });
    return;
  }
  try {
    const account = await ensureWalletAccount(userId);
    if (BigInt(account.balanceDzd) < BigInt(parsed.data.amountDzd)) {
      res.status(409).json({ error: "insufficient_balance" });
      return;
    }
    const [recent] = await db.select({ count: sql<number>`count(*)::int` })
      .from(walletOrderPayments)
      .where(and(
        customerWalletOwnerFilter(res, walletOrderPayments.clerkUserId),
        eq(walletOrderPayments.status, "pending"),
        gte(walletOrderPayments.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
      ));
    if (Number(recent?.count ?? 0) >= 5) {
      res.status(429).json({ error: "too_many_order_payment_requests" });
      return;
    }
    const [request] = await db.insert(walletOrderPayments).values({
      walletId: account.id,
      clerkUserId: userId,
      amountDzd: parsed.data.amountDzd,
      orderReference,
      status: "pending",
    }).returning({ id: walletOrderPayments.id, status: walletOrderPayments.status });
    res.status(201).json(request);
  } catch (error) {
    if (operationError(res, error)) return;
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "order_payment_exists" });
      return;
    }
    res.status(503).json({ error: "wallet_unavailable" });
  }
});

router.post("/wallet/notifications/:id/read", async (req, res): Promise<void> => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "invalid_notification_id" });
    return;
  }
  try {
    const [updated] = await db.update(walletNotifications)
      .set({ readAt: new Date() })
      .where(and(
        eq(walletNotifications.id, parsedId.data),
        customerWalletOwnerFilter(res, walletNotifications.clerkUserId),
        isNull(walletNotifications.readAt),
      ))
      .returning({ id: walletNotifications.id });
    res.json({ read: Boolean(updated) });
  } catch {
    res.status(503).json({ error: "wallet_unavailable" });
  }
});

router.get("/admin/wallet/overview", async (_req, res): Promise<void> => {
  try {
    const [topUps, refunds, payments, transactions, methods] = await Promise.all([
      db.select({
        id: walletTopUps.id,
        clerkUserId: walletTopUps.clerkUserId,
        customerEmail: walletAccounts.customerEmail,
        amountDzd: walletTopUps.amountDzd,
        creditedAmountDzd: walletTopUps.creditedAmountDzd,
        requestReference: walletTopUps.requestReference,
        method: walletTopUps.method,
        paymentReference: walletTopUps.paymentReference,
        status: walletTopUps.status,
        hasProof: sql<boolean>`${walletTopUps.proofMimeType} IS NOT NULL`,
        createdAt: walletTopUps.createdAt,
        submittedAt: walletTopUps.submittedAt,
        reviewedAt: walletTopUps.reviewedAt,
        adminNote: walletTopUps.adminNote,
      }).from(walletTopUps)
        .innerJoin(walletAccounts, eq(walletTopUps.walletId, walletAccounts.id))
        .orderBy(desc(walletTopUps.createdAt)),
      db.select({
        id: walletRefunds.id,
        clerkUserId: walletRefunds.clerkUserId,
        customerEmail: walletAccounts.customerEmail,
        amountDzd: walletRefunds.amountDzd,
        orderReference: walletRefunds.orderReference,
        reason: walletRefunds.reason,
        status: walletRefunds.status,
        createdAt: walletRefunds.createdAt,
      }).from(walletRefunds)
        .innerJoin(walletAccounts, eq(walletRefunds.walletId, walletAccounts.id))
        .where(eq(walletRefunds.status, "pending"))
        .orderBy(desc(walletRefunds.createdAt)).limit(100),
      db.select({
        id: walletOrderPayments.id,
        clerkUserId: walletOrderPayments.clerkUserId,
        customerEmail: walletAccounts.customerEmail,
        amountDzd: walletOrderPayments.amountDzd,
        orderReference: walletOrderPayments.orderReference,
        status: walletOrderPayments.status,
        createdAt: walletOrderPayments.createdAt,
      }).from(walletOrderPayments)
        .innerJoin(walletAccounts, eq(walletOrderPayments.walletId, walletAccounts.id))
        .where(eq(walletOrderPayments.status, "pending"))
        .orderBy(desc(walletOrderPayments.createdAt)).limit(100),
      db.select({
        id: walletTransactions.id,
        clerkUserId: walletTransactions.clerkUserId,
        customerEmail: walletAccounts.customerEmail,
        kind: walletTransactions.kind,
        direction: walletTransactions.direction,
        amountDzd: walletTransactions.amountDzd,
        balanceAfterDzd: walletTransactions.balanceAfterDzd,
        referenceType: walletTransactions.referenceType,
        referenceId: walletTransactions.referenceId,
        referenceLabel: walletTransactions.referenceLabel,
        paymentMethod: walletTransactions.paymentMethod,
        memo: walletTransactions.memo,
        createdAt: walletTransactions.createdAt,
      }).from(walletTransactions)
        .innerJoin(walletAccounts, eq(walletTransactions.walletId, walletAccounts.id))
        .orderBy(desc(walletTransactions.createdAt)).limit(100),
      availableMethodSettings(),
    ]);
    res.json({
      topUps,
      refunds,
      orderPayments: payments,
      transactions: transactions.map((transaction) => ({ ...transaction, status: "completed" as const })),
      paymentMethods: methods,
    });
  } catch {
    res.status(503).json({ error: "wallet_admin_unavailable" });
  }
});

router.get("/admin/wallet/accounts", async (req, res): Promise<void> => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const safeSearch = search.replace(/[%_]/g, "").trim();
  if (safeSearch.length < 3 || safeSearch.length > 320) {
    res.status(400).json({ error: "invalid_search" });
    return;
  }
  try {
    const accounts = await db.select({
      id: walletAccounts.id,
      clerkUserId: walletAccounts.clerkUserId,
      customerEmail: walletAccounts.customerEmail,
      balanceDzd: walletAccounts.balanceDzd,
      createdAt: walletAccounts.createdAt,
    }).from(walletAccounts)
      .where(ilike(walletAccounts.customerEmail, `%${safeSearch}%`))
      .orderBy(desc(walletAccounts.createdAt)).limit(25);
    res.json({ accounts });
  } catch {
    res.status(503).json({ error: "wallet_admin_unavailable" });
  }
});

router.get("/admin/wallet/top-ups/:id/proof", async (req, res): Promise<void> => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(400).json({ error: "invalid_request_id" });
    return;
  }
  try {
    const [row] = await db.select({
      proofData: walletTopUps.proofData,
      proofMimeType: walletTopUps.proofMimeType,
    }).from(walletTopUps).where(eq(walletTopUps.id, parsedId.data)).limit(1);
    sendPrivateProof(res, row?.proofData ?? null, row?.proofMimeType ?? null);
  } catch {
    res.status(503).json({ error: "proof_unavailable" });
  }
});

router.put("/admin/wallet/payment-methods/:method", async (req, res): Promise<void> => {
  const parsedMethod = methodSchema.safeParse(req.params.method);
  const schema = z.object({
    enabled: z.boolean(),
    instructions: z.string().trim().max(2000),
    complianceConfirmed: z.boolean().default(false),
  }).strict();
  const parsed = schema.safeParse(req.body);
  if (!parsedMethod.success || !parsed.success) {
    res.status(400).json({ error: "invalid_payment_settings" });
    return;
  }
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(password|passcode|pin|otp|one[- ]time code|private key|secret key|seed phrase|recovery phrase|api key)\b/i.test(parsed.data.instructions)) {
    res.status(400).json({ error: "sensitive_payment_data" });
    return;
  }
  if (parsed.data.enabled && (
    !parsed.data.complianceConfirmed ||
    parsed.data.instructions.length < MIN_PAYMENT_INSTRUCTIONS_LENGTH
  )) {
    res.status(400).json({ error: "payment_setup_incomplete" });
    return;
  }
  const actor = String(res.locals.storeAdminUserId ?? "");
  if (!actor) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  const confirmedAt = parsed.data.enabled ? new Date() : null;
  try {
    const saved = await savePaymentMethodSettings({
      method: parsedMethod.data,
      enabled: parsed.data.enabled,
      instructions: parsed.data.instructions,
      complianceConfirmed: parsed.data.complianceConfirmed,
      updatedBy: actor,
      complianceConfirmedBy: parsed.data.enabled ? actor : null,
      complianceConfirmedAt: confirmedAt,
    });
    res.json(saved);
  } catch {
    res.status(503).json({ error: "payment_settings_unavailable" });
  }
});

router.post("/admin/wallet/refunds", async (req, res): Promise<void> => {
  const parsed = refundSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_refund" });
    return;
  }
  const normalizedEmail = parsed.data.customerEmail.trim().toLowerCase();
  const orderReference = normalizeReference(parsed.data.orderReference);
  const client = getStoreClerkClient();
  if (!client) {
    res.status(503).json({ error: "admin_identity_unavailable" });
    return;
  }
  try {
    const result = await client.users.getUserList({ emailAddress: [normalizedEmail], limit: 2 });
    const user = result.data.find((candidate) => candidate.emailAddresses.some(
      (address) => address.emailAddress.trim().toLowerCase() === normalizedEmail &&
        address.verification?.status === "verified",
    ));
    if (!user) {
      res.status(404).json({ error: "verified_customer_not_found" });
      return;
    }
    const account = await ensureWalletAccount(user.id);
    const [refund] = await db.insert(walletRefunds).values({
      walletId: account.id,
      clerkUserId: user.id,
      amountDzd: parsed.data.amountDzd,
      orderReference,
      reason: parsed.data.reason || null,
      status: "pending",
    }).returning({ id: walletRefunds.id, status: walletRefunds.status });
    res.status(201).json(refund);
  } catch (error) {
    if (operationError(res, error)) return;
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "refund_already_exists_for_order" });
      return;
    }
    res.status(503).json({ error: "refund_unavailable" });
  }
});

const moderate = async (
  action: "approve" | "reject",
  recordType: "top-up" | "refund" | "order-payment",
  id: string,
  actorClerkUserId: string,
  adminNote: string | null,
  creditedAmountDzd?: string,
) => {
  if (recordType === "top-up") return action === "approve"
    ? approveTopUp(id, actorClerkUserId, creditedAmountDzd ?? "", adminNote)
    : rejectTopUp(id, actorClerkUserId, adminNote);
  if (recordType === "refund") return action === "approve"
    ? approveRefund(id, actorClerkUserId, adminNote)
    : rejectRefund(id, actorClerkUserId, adminNote);
  return action === "approve"
    ? approveOrderPayment(id, actorClerkUserId, adminNote)
    : rejectOrderPayment(id, actorClerkUserId, adminNote);
};

function addModerationRoute(path: string, type: "top-up" | "refund" | "order-payment", action: "approve" | "reject") {
  router.post(path, async (req, res): Promise<void> => {
    const parsedId = z.string().uuid().safeParse(req.params.id);
    const bodySchema = type === "top-up" && action === "approve" ? topUpApprovalSchema : moderationSchema;
    const parsedBody = bodySchema.safeParse(req.body ?? {});
    if (!parsedId.success || !parsedBody.success) {
      res.status(400).json({ error: "invalid_moderation_request" });
      return;
    }
    const actor = getAuth(req).userId ?? "";
    const body = parsedBody.data as z.infer<typeof moderationSchema> & { creditedAmountDzd?: string };
    try {
      const result = await moderate(
        action,
        type,
        parsedId.data,
        actor,
        body.adminNote || null,
        body.creditedAmountDzd,
      );
      res.json(result);
    } catch (error) {
      if (operationError(res, error)) return;
      res.status(503).json({ error: "wallet_moderation_unavailable" });
    }
  });
}

addModerationRoute("/admin/wallet/top-ups/:id/approve", "top-up", "approve");
addModerationRoute("/admin/wallet/top-ups/:id/reject", "top-up", "reject");
addModerationRoute("/admin/wallet/refunds/:id/approve", "refund", "approve");
addModerationRoute("/admin/wallet/refunds/:id/reject", "refund", "reject");
addModerationRoute("/admin/wallet/order-payments/:id/approve", "order-payment", "approve");
addModerationRoute("/admin/wallet/order-payments/:id/reject", "order-payment", "reject");

return router;
}

const router = createWalletRouter();
export default router;
