import { sql } from "drizzle-orm";
import { check, integer, pgTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const storeAdminBindings = pgTable(
  "store_admin_bindings",
  {
    singletonId: integer("singleton_id").primaryKey().notNull().default(1),
    clerkUserId: varchar("clerk_user_id", { length: 255 }).notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("store_admin_bindings_singleton_only", sql`${table.singletonId} = 1`),
    uniqueIndex("store_admin_bindings_clerk_user_id_unique").on(table.clerkUserId),
  ],
);
