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
    items: jsonb("items").$type<CustomerOrderLine[]>().notNull(),
    knownSubtotalDzd: integer("known_subtotal_dzd").notNull().default(0),
    requestedTotalDzd: integer("requested_total_dzd"),
    unpricedCount: integer("unpriced_count").notNull().default(0),
    note: text("note"),
    status: customerOrderStatus("status").notNull().default("pending"),
    paymentMethod: customerOrderPaymentMethod("payment_method"),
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

export type CustomerOrder = typeof customerOrders.$inferSelect;
export type CustomerOrderStatusEvent = typeof customerOrderStatusEvents.$inferSelect;
