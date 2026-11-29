import { index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const customerReviewStatus = pgEnum("customer_review_status", [
  "pending",
  "approved",
  "rejected",
]);

export const customerReviews = pgTable(
  "customer_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull(),
    name: varchar("name", { length: 80 }),
    orderReference: varchar("order_reference", { length: 80 }),
    status: customerReviewStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    moderatedAt: timestamp("moderated_at", { withTimezone: true, mode: "date" }),
    clientHash: varchar("client_hash", { length: 64 }).notNull(),
    duplicateHash: varchar("duplicate_hash", { length: 64 }).notNull(),
  },
  (table) => [
    uniqueIndex("customer_reviews_duplicate_hash_unique").on(table.duplicateHash),
    index("customer_reviews_status_created_idx").on(table.status, table.createdAt),
    index("customer_reviews_client_created_idx").on(table.clientHash, table.createdAt),
  ],
);
