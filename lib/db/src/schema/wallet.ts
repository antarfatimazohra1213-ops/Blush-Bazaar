import {
  boolean,
  check,
  customType,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const walletPaymentMethod = pgEnum("wallet_payment_method", ["baridimob", "ccp", "binance"]);
export const walletTopUpStatus = pgEnum("wallet_top_up_status", ["awaiting_proof", "pending", "approved", "rejected"]);
export const walletRefundStatus = pgEnum("wallet_refund_status", ["pending", "credited", "rejected"]);
export const walletOrderPaymentStatus = pgEnum("wallet_order_payment_status", ["pending", "approved", "rejected"]);
export const walletTransactionKind = pgEnum("wallet_transaction_kind", ["top_up", "refund", "order_payment"]);
export const walletTransactionDirection = pgEnum("wallet_transaction_direction", ["credit", "debit"]);
export const walletNotificationType = pgEnum("wallet_notification_type", ["top_up_approved", "top_up_rejected", "refund_credited", "order_payment_approved", "order_payment_rejected"]);

export const walletAccounts = pgTable(
  "wallet_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    customerEmail: varchar("customer_email", { length: 320 }),
    balanceDzd: numeric("balance_dzd", { precision: 14, scale: 0 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("wallet_accounts_clerk_user_unique").on(table.clerkUserId),
    index("wallet_accounts_email_idx").on(table.customerEmail),
    check("wallet_accounts_balance_nonnegative", sql`${table.balanceDzd} >= 0`),
  ],
);

export const walletPaymentMethodSettings = pgTable(
  "wallet_payment_method_settings",
  {
    method: walletPaymentMethod("method").primaryKey(),
    enabled: boolean("enabled").notNull().default(false),
    instructions: text("instructions").notNull().default(""),
    complianceConfirmedAt: timestamp("compliance_confirmed_at", { withTimezone: true, mode: "date" }),
    complianceConfirmedBy: varchar("compliance_confirmed_by", { length: 255 }),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedBy: varchar("updated_by", { length: 255 }),
  },
  (table) => [
    check("wallet_payment_method_requires_instructions", sql`NOT ${table.enabled} OR length(trim(${table.instructions})) > 0`),
    check("wallet_payment_method_requires_compliance", sql`NOT ${table.enabled} OR (${table.complianceConfirmedAt} IS NOT NULL AND ${table.complianceConfirmedBy} IS NOT NULL)`),
  ],
);

export const walletTopUps = pgTable(
  "wallet_top_ups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id").notNull().references(() => walletAccounts.id, { onDelete: "restrict" }),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    requestReference: varchar("request_reference", { length: 40 }).notNull()
      .default(sql`'CS-' || upper(replace(gen_random_uuid()::text, '-', ''))`),
    amountDzd: numeric("amount_dzd", { precision: 14, scale: 0 }).notNull(),
    creditedAmountDzd: numeric("credited_amount_dzd", { precision: 14, scale: 0 }),
    method: walletPaymentMethod("method").notNull(),
    paymentReference: varchar("payment_reference", { length: 120 }),
    status: walletTopUpStatus("status").notNull().default("pending"),
    proofData: bytea("proof_data"),
    proofMimeType: varchar("proof_mime_type", { length: 40 }),
    proofSha256: varchar("proof_sha256", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "date" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    reviewedBy: varchar("reviewed_by", { length: 255 }),
    adminNote: varchar("admin_note", { length: 500 }),
  },
  (table) => [
    uniqueIndex("wallet_top_ups_request_reference_unique").on(table.requestReference),
    uniqueIndex("wallet_top_ups_method_reference_unique").on(table.method, table.paymentReference),
    uniqueIndex("wallet_top_ups_proof_hash_unique").on(table.proofSha256),
    index("wallet_top_ups_wallet_created_idx").on(table.walletId, table.createdAt),
    index("wallet_top_ups_status_created_idx").on(table.status, table.createdAt),
    check("wallet_top_ups_amount_positive", sql`${table.amountDzd} > 0`),
    check("wallet_top_ups_credit_amount_positive", sql`${table.creditedAmountDzd} IS NULL OR ${table.creditedAmountDzd} > 0`),
    check("wallet_top_ups_credit_only_after_approval", sql`${table.creditedAmountDzd} IS NULL OR ${table.status} = 'approved'`),
    check("wallet_top_ups_proof_fields_complete", sql`(${table.proofData} IS NULL AND ${table.proofMimeType} IS NULL AND ${table.proofSha256} IS NULL) OR (${table.proofData} IS NOT NULL AND ${table.proofMimeType} IS NOT NULL AND ${table.proofSha256} IS NOT NULL)`),
  ],
);

export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id").notNull().references(() => walletAccounts.id, { onDelete: "restrict" }),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    kind: walletTransactionKind("kind").notNull(),
    direction: walletTransactionDirection("direction").notNull(),
    amountDzd: numeric("amount_dzd", { precision: 14, scale: 0 }).notNull(),
    balanceAfterDzd: numeric("balance_after_dzd", { precision: 14, scale: 0 }).notNull(),
    referenceType: varchar("reference_type", { length: 32 }).notNull(),
    referenceId: uuid("reference_id").notNull(),
    referenceLabel: varchar("reference_label", { length: 120 }),
    paymentMethod: walletPaymentMethod("payment_method"),
    idempotencyKey: varchar("idempotency_key", { length: 180 }).notNull(),
    actorClerkUserId: varchar("actor_clerk_user_id", { length: 255 }),
    memo: varchar("memo", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("wallet_transactions_idempotency_unique").on(table.idempotencyKey),
    index("wallet_transactions_wallet_created_idx").on(table.walletId, table.createdAt),
    index("wallet_transactions_user_created_idx").on(table.clerkUserId, table.createdAt),
    check("wallet_transactions_amount_positive", sql`${table.amountDzd} > 0`),
    check("wallet_transactions_balance_nonnegative", sql`${table.balanceAfterDzd} >= 0`),
  ],
);

export const walletRefunds = pgTable(
  "wallet_refunds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id").notNull().references(() => walletAccounts.id, { onDelete: "restrict" }),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    amountDzd: numeric("amount_dzd", { precision: 14, scale: 0 }).notNull(),
    orderReference: varchar("order_reference", { length: 120 }).notNull(),
    reason: varchar("reason", { length: 500 }),
    status: walletRefundStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    reviewedBy: varchar("reviewed_by", { length: 255 }),
    adminNote: varchar("admin_note", { length: 500 }),
  },
  (table) => [
    uniqueIndex("wallet_refunds_wallet_order_unique").on(table.walletId, table.orderReference),
    index("wallet_refunds_wallet_created_idx").on(table.walletId, table.createdAt),
    index("wallet_refunds_status_created_idx").on(table.status, table.createdAt),
    check("wallet_refunds_amount_positive", sql`${table.amountDzd} > 0`),
  ],
);

export const walletOrderPayments = pgTable(
  "wallet_order_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id").notNull().references(() => walletAccounts.id, { onDelete: "restrict" }),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    amountDzd: numeric("amount_dzd", { precision: 14, scale: 0 }).notNull(),
    orderReference: varchar("order_reference", { length: 120 }).notNull(),
    status: walletOrderPaymentStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    reviewedBy: varchar("reviewed_by", { length: 255 }),
    adminNote: varchar("admin_note", { length: 500 }),
  },
  (table) => [
    uniqueIndex("wallet_order_payments_reference_unique").on(table.orderReference),
    index("wallet_order_payments_wallet_created_idx").on(table.walletId, table.createdAt),
    index("wallet_order_payments_status_created_idx").on(table.status, table.createdAt),
    check("wallet_order_payments_amount_positive", sql`${table.amountDzd} > 0`),
  ],
);

export const walletNotifications = pgTable(
  "wallet_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id").notNull().references(() => walletAccounts.id, { onDelete: "restrict" }),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    type: walletNotificationType("type").notNull(),
    referenceId: uuid("reference_id").notNull(),
    amountDzd: numeric("amount_dzd", { precision: 14, scale: 0 }),
    referenceLabel: varchar("reference_label", { length: 120 }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    uniqueIndex("wallet_notifications_reference_unique").on(table.type, table.referenceId),
    index("wallet_notifications_user_created_idx").on(table.clerkUserId, table.createdAt),
  ],
);
