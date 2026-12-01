import { pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { customerOrderPaymentMethod } from "./customer-orders";

export const customerOrderPaymentSettings = pgTable("customer_order_payment_settings", {
  method: customerOrderPaymentMethod("method").primaryKey(),
  accountDetails: text("account_details").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  updatedBy: varchar("updated_by", { length: 255 }),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
});

export type CustomerOrderPaymentSetting = typeof customerOrderPaymentSettings.$inferSelect;
