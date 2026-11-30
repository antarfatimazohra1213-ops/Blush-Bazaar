import { sql } from "drizzle-orm";
import { boolean, check, integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const promotionalBannerState = pgTable("promotional_banner_state", {
  id: integer("id").primaryKey().default(1),
  initializedAt: timestamp("initialized_at", { withTimezone: true }).notNull().defaultNow(),
  heroArtworkConfigured: boolean("hero_artwork_configured").notNull().default(false),
}, (table) => [check("promotional_banner_state_singleton", sql`${table.id} = 1`)]);

export const promotionalBannerImages = pgTable("promotional_banner_images", {
  id: uuid("id").primaryKey().defaultRandom(),
  adminUserId: varchar("admin_user_id", { length: 255 }).notNull(),
  sourcePath: text("source_path").notNull(),
  objectPath: text("object_path"),
  contentType: varchar("content_type", { length: 40 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  width: integer("width"),
  height: integer("height"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const promotionalBanners = pgTable("promotional_banners", {
  id: uuid("id").primaryKey().defaultRandom(),
  titleEn: varchar("title_en", { length: 120 }).notNull(),
  titleAr: varchar("title_ar", { length: 120 }).notNull(),
  destination: text("destination"),
  imageId: uuid("image_id").references(() => promotionalBannerImages.id),
  builtinImage: varchar("builtin_image", { length: 80 }),
  active: boolean("active").notNull().default(false),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("promotional_banners_image_unique").on(table.imageId),
  check("promotional_banner_one_image", sql`(${table.imageId} IS NOT NULL) <> (${table.builtinImage} IS NOT NULL)`),
]);
