import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import {
  walletAccounts,
  walletNotifications,
  walletOrderPayments,
  walletRefunds,
  walletTopUps,
  walletTransactions,
} from "@workspace/db/schema";
import { getStoreClerkClient } from "../middlewares/storeAdmin";

export const MAX_WALLET_AMOUNT_DZD = 100_000_000n;
export const MAX_WALLET_BALANCE_DZD = 99_999_999_999_999n;

export class WalletOperationError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string) {
    super(code);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function parseWalletAmount(value: unknown): string | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,13}$/.test(value)) return null;
  try {
    const amount = BigInt(value);
    return amount <= MAX_WALLET_AMOUNT_DZD ? amount.toString() : null;
  } catch {
    return null;
  }
}

export async function ensureWalletAccount(clerkUserId: string) {
  const clerk = getStoreClerkClient();
  if (!clerk) throw new WalletOperationError(503, "wallet_unavailable");

  let user;
  try {
    user = await clerk.users.getUser(clerkUserId);
  } catch {
    throw new WalletOperationError(503, "wallet_unavailable");
  }
  const primaryEmail = user.emailAddresses.find((email) => email.id === user.primaryEmailAddressId);
  if (!primaryEmail || primaryEmail.verification?.status !== "verified") {
    throw new WalletOperationError(403, "verified_email_required");
  }

  const [account] = await db
    .insert(walletAccounts)
    .values({ clerkUserId, customerEmail: primaryEmail.emailAddress.trim().toLowerCase() })
    .onConflictDoUpdate({
      target: walletAccounts.clerkUserId,
      set: { customerEmail: primaryEmail.emailAddress.trim().toLowerCase(), updatedAt: new Date() },
    })
    .returning();
  if (!account) throw new WalletOperationError(503, "wallet_unavailable");
  return account;
}

export async function createTopUpRequest(
  input: {
    walletId: string;
    clerkUserId: string;
    amountDzd: string;
    method: "baridimob" | "ccp" | "binance";
    paymentReference: string | null;
  },
  database: typeof db = db,
) {
  const requestReference = `CS-${randomUUID().replaceAll("-", "").toUpperCase()}`;
  const [request] = await database.insert(walletTopUps).values({
    ...input,
    requestReference,
    status: "pending",
  }).returning({
    id: walletTopUps.id,
    requestReference: walletTopUps.requestReference,
    status: walletTopUps.status,
  });
  return request;
}

async function insertNotification(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  data: {
    walletId: string;
    clerkUserId: string;
    type: "top_up_approved" | "top_up_rejected" | "refund_credited" | "order_payment_approved" | "order_payment_rejected";
    referenceId: string;
    amountDzd: string;
    referenceLabel: string;
  },
) {
  await tx.insert(walletNotifications).values(data).onConflictDoNothing();
}

async function updateBalance(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  walletId: string,
  direction: "credit" | "debit",
  amountDzd: string,
) {
  const [account] = await tx
    .select()
    .from(walletAccounts)
    .where(eq(walletAccounts.id, walletId))
    .for("update");
  if (!account) throw new WalletOperationError(404, "wallet_not_found");

  const current = BigInt(account.balanceDzd);
  const amount = BigInt(amountDzd);
  if (direction === "debit" && current < amount) {
    throw new WalletOperationError(409, "insufficient_balance");
  }
  const next = direction === "credit" ? current + amount : current - amount;
  if (next < 0n) throw new WalletOperationError(409, "insufficient_balance");
  if (next > MAX_WALLET_BALANCE_DZD) throw new WalletOperationError(409, "balance_limit");
  const nextBalance = next.toString();
  await tx.update(walletAccounts).set({ balanceDzd: nextBalance, updatedAt: new Date() }).where(eq(walletAccounts.id, walletId));
  return nextBalance;
}

export async function approveTopUp(
  id: string,
  actorClerkUserId: string,
  creditedAmountDzd: string,
  adminNote: string | null,
  database: typeof db = db,
) {
  const parsedCreditAmount = parseWalletAmount(creditedAmountDzd);
  if (!parsedCreditAmount) throw new WalletOperationError(400, "invalid_credit_amount");

  return database.transaction(async (tx) => {
    const [row] = await tx.select().from(walletTopUps).where(eq(walletTopUps.id, id)).for("update");
    if (!row) throw new WalletOperationError(404, "top_up_not_found");
    if (row.status === "approved") return { status: row.status, changed: false };
    if (row.status !== "pending" && row.status !== "awaiting_proof") {
      throw new WalletOperationError(409, "top_up_not_pending");
    }

    const balanceAfter = await updateBalance(tx, row.walletId, "credit", parsedCreditAmount);
    await tx.insert(walletTransactions).values({
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      kind: "top_up",
      direction: "credit",
      amountDzd: parsedCreditAmount,
      balanceAfterDzd: balanceAfter,
      referenceType: "top_up",
      referenceId: row.id,
      referenceLabel: row.requestReference,
      paymentMethod: row.method,
      idempotencyKey: `top-up:${row.id}`,
      actorClerkUserId,
      memo: `Manual ${row.method} top-up · ${row.requestReference}${row.paymentReference ? ` · Payment ${row.paymentReference}` : ""}`,
    });
    const now = new Date();
    await tx.update(walletTopUps).set({
      status: "approved",
      creditedAmountDzd: parsedCreditAmount,
      reviewedAt: now,
      reviewedBy: actorClerkUserId,
      adminNote,
    }).where(eq(walletTopUps.id, row.id));
    await insertNotification(tx, {
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      type: "top_up_approved",
      referenceId: row.id,
      amountDzd: parsedCreditAmount,
      referenceLabel: row.requestReference,
    });
    return { status: "approved", changed: true };
  });
}

export async function rejectTopUp(
  id: string,
  actorClerkUserId: string,
  adminNote: string | null,
  database: typeof db = db,
) {
  return database.transaction(async (tx) => {
    const [row] = await tx.select().from(walletTopUps).where(eq(walletTopUps.id, id)).for("update");
    if (!row) throw new WalletOperationError(404, "top_up_not_found");
    if (row.status === "rejected") return { status: row.status, changed: false };
    if (row.status !== "pending" && row.status !== "awaiting_proof") {
      throw new WalletOperationError(409, "top_up_not_pending");
    }
    const now = new Date();
    await tx.update(walletTopUps).set({ status: "rejected", reviewedAt: now, reviewedBy: actorClerkUserId, adminNote }).where(eq(walletTopUps.id, row.id));
    await insertNotification(tx, {
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      type: "top_up_rejected",
      referenceId: row.id,
      amountDzd: row.amountDzd,
      referenceLabel: row.requestReference,
    });
    return { status: "rejected", changed: true };
  });
}

export async function approveRefund(
  id: string,
  actorClerkUserId: string,
  adminNote: string | null,
  database: typeof db = db,
) {
  return database.transaction(async (tx) => {
    const [row] = await tx.select().from(walletRefunds).where(eq(walletRefunds.id, id)).for("update");
    if (!row) throw new WalletOperationError(404, "refund_not_found");
    if (row.status === "credited") return { status: row.status, changed: false };
    if (row.status !== "pending") throw new WalletOperationError(409, "refund_not_pending");

    const balanceAfter = await updateBalance(tx, row.walletId, "credit", row.amountDzd);
    await tx.insert(walletTransactions).values({
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      kind: "refund",
      direction: "credit",
      amountDzd: row.amountDzd,
      balanceAfterDzd: balanceAfter,
      referenceType: "refund",
      referenceId: row.id,
      referenceLabel: row.orderReference,
      paymentMethod: null,
      idempotencyKey: `refund:${row.id}`,
      actorClerkUserId,
      memo: `Refund for ${row.orderReference}`,
    });
    const now = new Date();
    await tx.update(walletRefunds).set({ status: "credited", reviewedAt: now, reviewedBy: actorClerkUserId, adminNote }).where(eq(walletRefunds.id, row.id));
    await insertNotification(tx, {
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      type: "refund_credited",
      referenceId: row.id,
      amountDzd: row.amountDzd,
      referenceLabel: row.orderReference,
    });
    return { status: "credited", changed: true };
  });
}

export async function rejectRefund(id: string, actorClerkUserId: string, adminNote: string | null) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(walletRefunds).where(eq(walletRefunds.id, id)).for("update");
    if (!row) throw new WalletOperationError(404, "refund_not_found");
    if (row.status === "rejected") return { status: row.status, changed: false };
    if (row.status !== "pending") throw new WalletOperationError(409, "refund_not_pending");
    const now = new Date();
    await tx.update(walletRefunds).set({ status: "rejected", reviewedAt: now, reviewedBy: actorClerkUserId, adminNote }).where(eq(walletRefunds.id, row.id));
    return { status: "rejected", changed: true };
  });
}

export async function approveOrderPayment(
  id: string,
  actorClerkUserId: string,
  adminNote: string | null,
  database: typeof db = db,
) {
  return database.transaction(async (tx) => {
    const [row] = await tx.select().from(walletOrderPayments).where(eq(walletOrderPayments.id, id)).for("update");
    if (!row) throw new WalletOperationError(404, "order_payment_not_found");
    if (row.status === "approved") return { status: row.status, changed: false };
    if (row.status !== "pending") throw new WalletOperationError(409, "order_payment_not_pending");

    const balanceAfter = await updateBalance(tx, row.walletId, "debit", row.amountDzd);
    await tx.insert(walletTransactions).values({
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      kind: "order_payment",
      direction: "debit",
      amountDzd: row.amountDzd,
      balanceAfterDzd: balanceAfter,
      referenceType: "order_payment",
      referenceId: row.id,
      referenceLabel: row.orderReference,
      paymentMethod: null,
      idempotencyKey: `order-payment:${row.id}`,
      actorClerkUserId,
      memo: `Wallet payment for ${row.orderReference}`,
    });
    const now = new Date();
    await tx.update(walletOrderPayments).set({ status: "approved", reviewedAt: now, reviewedBy: actorClerkUserId, adminNote }).where(eq(walletOrderPayments.id, row.id));
    await insertNotification(tx, {
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      type: "order_payment_approved",
      referenceId: row.id,
      amountDzd: row.amountDzd,
      referenceLabel: row.orderReference,
    });
    return { status: "approved", changed: true };
  });
}

export async function rejectOrderPayment(id: string, actorClerkUserId: string, adminNote: string | null) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(walletOrderPayments).where(eq(walletOrderPayments.id, id)).for("update");
    if (!row) throw new WalletOperationError(404, "order_payment_not_found");
    if (row.status === "rejected") return { status: row.status, changed: false };
    if (row.status !== "pending") throw new WalletOperationError(409, "order_payment_not_pending");
    const now = new Date();
    await tx.update(walletOrderPayments).set({ status: "rejected", reviewedAt: now, reviewedBy: actorClerkUserId, adminNote }).where(eq(walletOrderPayments.id, row.id));
    await insertNotification(tx, {
      walletId: row.walletId,
      clerkUserId: row.clerkUserId,
      type: "order_payment_rejected",
      referenceId: row.id,
      amountDzd: row.amountDzd,
      referenceLabel: row.orderReference,
    });
    return { status: "rejected", changed: true };
  });
}

export function normalizeReference(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}
