import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const adminPushVapidSettings = pgTable(
  "admin_push_vapid_settings",
  {
    singletonId: integer("singleton_id").primaryKey().default(1),
    publicKey: varchar("public_key", { length: 128 }).notNull(),
    encryptedPrivateKey: text("encrypted_private_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("admin_push_vapid_settings_singleton_only", sql`${table.singletonId} = 1`),
  ],
);

export const adminPushSubscriptions = pgTable(
  "admin_push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminUserId: varchar("admin_user_id", { length: 255 }).notNull(),
    endpointHash: varchar("endpoint_hash", { length: 64 }).notNull(),
    encryptedSubscription: text("encrypted_subscription").notNull(),
    userAgent: varchar("user_agent", { length: 512 }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    uniqueIndex("admin_push_subscriptions_endpoint_hash_unique").on(table.endpointHash),
    index("admin_push_subscriptions_admin_user_idx").on(table.adminUserId),
  ],
);

export type AdminPushVapidSettings = typeof adminPushVapidSettings.$inferSelect;
export type AdminPushSubscription = typeof adminPushSubscriptions.$inferSelect;
