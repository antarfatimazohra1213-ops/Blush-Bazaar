import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const customerOrderStatus = pgEnum("customer_order_status", [
  "pending",
  "accepted",
  "rejected",
  "processing",
  "completed",
]);

export const customerOrderPaymentMethod = pgEnum("customer_order_payment_method", [
  "baridimob",
  "ccp",
  "binance",
]);

export const customerOrderCompletionEmailStatus = pgEnum("customer_order_completion_email_status", [
  "not_started",
  "not_configured",
  "sending",
  "sent",
  "failed",
  "skipped",
]);

export type CustomerOrderLine = {
  gameSlug: string;
  gameName: string;
  gameNameAr?: string;
  itemLabel: string;
  itemLabelAr?: string;
  quantity: number;
  playerId: string;
  server: string | null;
  platform: string | null;
  unitDzd: number | null;
  lineTotalDzd: number | null;
};

export const customerOrders = pgTable(
  "customer_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reference: varchar("reference", { length: 24 }).notNull(),
    customerName: varchar("customer_name", { length: 80 }).notNull(),
    customerPhone: varchar("customer_phone", { length: 24 }).notNull(),
    customerEmail: varchar("customer_email", { length: 254 }),
    customerLanguage: varchar("customer_language", { length: 2 }).notNull().default("en"),
    items: jsonb("items").$type<CustomerOrderLine[]>().notNull(),
    knownSubtotalDzd: integer("known_subtotal_dzd").notNull().default(0),
    requestedTotalDzd: integer("requested_total_dzd"),
    unpricedCount: integer("unpriced_count").notNull().default(0),
    note: text("note"),
    rejectionReason: text("rejection_reason"),
    status: customerOrderStatus("status").notNull().default("pending"),
    paymentMethod: customerOrderPaymentMethod("payment_method"),
    paymentTime: varchar("payment_time", { length: 5 }),
    acceptanceEmailStatus: customerOrderCompletionEmailStatus("acceptance_email_status")
      .notNull()
      .default("not_started"),
    acceptanceEmailAttempts: integer("acceptance_email_attempts").notNull().default(0),
    acceptanceEmailAttemptedAt: timestamp("acceptance_email_attempted_at", { withTimezone: true, mode: "date" }),
    acceptanceEmailSentAt: timestamp("acceptance_email_sent_at", { withTimezone: true, mode: "date" }),
    acceptanceEmailLastError: varchar("acceptance_email_last_error", { length: 500 }),
    completionEmailStatus: customerOrderCompletionEmailStatus("completion_email_status")
      .notNull()
      .default("not_started"),
    completionEmailAttempts: integer("completion_email_attempts").notNull().default(0),
    completionEmailAttemptedAt: timestamp("completion_email_attempted_at", { withTimezone: true, mode: "date" }),
    completionEmailSentAt: timestamp("completion_email_sent_at", { withTimezone: true, mode: "date" }),
    completionEmailLastError: varchar("completion_email_last_error", { length: 500 }),
    trackingTokenHash: varchar("tracking_token_hash", { length: 64 }).notNull(),
    clientHash: varchar("client_hash", { length: 64 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    statusUpdatedBy: varchar("status_updated_by", { length: 255 }),
  },
  (table) => [
    uniqueIndex("customer_orders_reference_unique").on(table.reference),
    uniqueIndex("customer_orders_tracking_token_hash_unique").on(table.trackingTokenHash),
    index("customer_orders_status_created_idx").on(table.status, table.createdAt),
    index("customer_orders_client_created_idx").on(table.clientHash, table.createdAt),
    check("customer_orders_known_subtotal_nonnegative", sql`${table.knownSubtotalDzd} >= 0`),
    check("customer_orders_requested_total_nonnegative", sql`${table.requestedTotalDzd} IS NULL OR ${table.requestedTotalDzd} >= 0`),
    check("customer_orders_unpriced_count_nonnegative", sql`${table.unpricedCount} >= 0`),
    check("customer_orders_language_valid", sql`${table.customerLanguage} IN ('en', 'ar')`),
    check("customer_orders_acceptance_email_attempts_nonnegative", sql`${table.acceptanceEmailAttempts} >= 0`),
    check("customer_orders_completion_email_attempts_nonnegative", sql`${table.completionEmailAttempts} >= 0`),
    check(
      "customer_orders_payment_time_format",
      sql`${table.paymentTime} IS NULL OR ${table.paymentTime} ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
  ],
);

export const customerOrderStatusEvents = pgTable(
  "customer_order_status_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => customerOrders.id, { onDelete: "cascade" }),
    status: customerOrderStatus("status").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    changedBy: varchar("changed_by", { length: 255 }),
  },
  (table) => [
    index("customer_order_status_events_order_changed_idx").on(table.orderId, table.changedAt),
  ],
);

export const customerOrderProofs = pgTable(
  "customer_order_proofs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .unique()
      .references(() => customerOrders.id, { onDelete: "cascade" }),
    objectPath: varchar("object_path", { length: 512 }).notNull().unique(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("customer_order_proofs_uploaded_idx").on(table.uploadedAt),
    check("customer_order_proofs_size_valid", sql`${table.sizeBytes} > 0 AND ${table.sizeBytes} <= 10485760`),
  ],
);

export const customerOrderNotifications = pgTable(
  "customer_order_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => customerOrders.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 24 }).notNull().default("new_order"),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("customer_order_notifications_created_idx").on(table.createdAt),
    index("customer_order_notifications_unread_idx").on(table.readAt),
    uniqueIndex("customer_order_notifications_one_new_order_unique")
      .on(table.orderId, table.kind),
    check("customer_order_notifications_kind_valid", sql`${table.kind} = 'new_order'`),
  ],
);

export type CustomerOrder = typeof customerOrders.$inferSelect;
export type CustomerOrderStatusEvent = typeof customerOrderStatusEvents.$inferSelect;
