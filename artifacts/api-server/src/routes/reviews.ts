import { createHmac } from "node:crypto";
import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@workspace/db";
import { customerReviews } from "@workspace/db/schema";
import { requireStoreAdmin, sameOrigin } from "../middlewares/storeAdmin";

const router: IRouter = Router();
const HOUR_MS = 60 * 60 * 1000;
const MAX_REVIEWS_PER_HOUR = 5;
const PUBLIC_REVIEW_LIMIT = 100;
const ADMIN_REVIEW_LIMIT = 200;

const submitSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1600),
  name: z.string().trim().max(80).optional().default(""),
  orderReference: z.string().trim().max(80).optional().default(""),
  website: z.string().max(0).optional().default(""),
}).strict();

const reviewStateSchema = z.enum(["pending", "approved", "rejected"]);

function responseReview(review: typeof customerReviews.$inferSelect) {
  return {
    id: review.id,
    rating: review.rating,
    comment: review.comment,
    name: review.name,
    createdAt: review.createdAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

router.get("/reviews", async (_req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const [aggregate] = await db
      .select({
        count: sql<number>`count(*)::int`,
        average: sql<number>`coalesce(round(avg(${customerReviews.rating})::numeric, 1), 0)::float`,
      })
      .from(customerReviews)
      .where(eq(customerReviews.status, "approved"));

    const rows = await db
      .select()
      .from(customerReviews)
      .where(eq(customerReviews.status, "approved"))
      .orderBy(desc(customerReviews.createdAt))
      .limit(PUBLIC_REVIEW_LIMIT);

    res.json({
      averageRating: Number(aggregate?.average ?? 0),
      totalApproved: Number(aggregate?.count ?? 0),
      reviews: rows.map(responseReview),
    });
  } catch {
    res.status(503).json({ error: "reviews_unavailable" });
  }
});

router.post("/reviews", async (req, res): Promise<void> => {
  if (!sameOrigin(req)) {
    res.status(403).json({ error: "forbidden" });
    return;
  }
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_review" });
    return;
  }
  if (parsed.data.website) {
    res.status(202).json({ status: "pending" });
    return;
  }

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    res.status(503).json({ error: "reviews_unavailable" });
    return;
  }

  const now = new Date();
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  const clientHash = createHmac("sha256", sessionSecret).update(clientIp).digest("hex");
  const normalized = [
    now.toISOString().slice(0, 10),
    parsed.data.rating,
    parsed.data.comment.toLocaleLowerCase("en").replace(/\s+/g, " "),
    parsed.data.name.toLocaleLowerCase("en"),
    parsed.data.orderReference.toLocaleLowerCase("en"),
  ].join("\u001f");
  const duplicateHash = createHmac("sha256", sessionSecret)
    .update(clientHash)
    .update("\u001f")
    .update(normalized)
    .digest("hex");

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${clientHash})::bigint)`);
      const [recent] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(customerReviews)
        .where(
          and(
            eq(customerReviews.clientHash, clientHash),
            gte(customerReviews.createdAt, new Date(now.getTime() - HOUR_MS)),
          ),
        );
      if (Number(recent?.count ?? 0) >= MAX_REVIEWS_PER_HOUR) {
        throw new Error("review_rate_limited");
      }

      await tx.insert(customerReviews).values({
        rating: parsed.data.rating,
        comment: parsed.data.comment,
        name: parsed.data.name || null,
        orderReference: parsed.data.orderReference || null,
        clientHash,
        duplicateHash,
        status: "pending",
      });
    });
    res.status(201).json({ status: "pending" });
  } catch (error) {
    if (error instanceof Error && error.message === "review_rate_limited") {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "duplicate_review" });
      return;
    }
    res.status(503).json({ error: "reviews_unavailable" });
  }
});

router.get("/admin/reviews", requireStoreAdmin, async (req, res): Promise<void> => {
  const parsed = reviewStateSchema.safeParse(req.query.status ?? "pending");
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_status" });
    return;
  }
  try {
    const rows = await db
      .select()
      .from(customerReviews)
      .where(eq(customerReviews.status, parsed.data))
      .orderBy(desc(customerReviews.createdAt))
      .limit(ADMIN_REVIEW_LIMIT);
    res.json({
      reviews: rows.map((review) => ({
        ...responseReview(review),
        orderReference: review.orderReference,
        status: review.status,
      })),
    });
  } catch {
    res.status(503).json({ error: "reviews_unavailable" });
  }
});

router.post("/admin/reviews/:id/approve", requireStoreAdmin, async (req, res): Promise<void> => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "invalid_id" });
    return;
  }
  try {
    const rows = await db
      .update(customerReviews)
      .set({ status: "approved", moderatedAt: new Date() })
      .where(and(eq(customerReviews.id, id.data), eq(customerReviews.status, "pending")))
      .returning({ id: customerReviews.id });
    if (!rows.length) {
      res.status(404).json({ error: "review_not_found" });
      return;
    }
    res.json({ status: "approved" });
  } catch {
    res.status(503).json({ error: "reviews_unavailable" });
  }
});

router.post("/admin/reviews/:id/reject", requireStoreAdmin, async (req, res): Promise<void> => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "invalid_id" });
    return;
  }
  try {
    const rows = await db
      .update(customerReviews)
      .set({ status: "rejected", moderatedAt: new Date() })
      .where(and(eq(customerReviews.id, id.data), eq(customerReviews.status, "pending")))
      .returning({ id: customerReviews.id });
    if (!rows.length) {
      res.status(404).json({ error: "review_not_found" });
      return;
    }
    res.json({ status: "rejected" });
  } catch {
    res.status(503).json({ error: "reviews_unavailable" });
  }
});

router.delete("/admin/reviews/:id", requireStoreAdmin, async (req, res): Promise<void> => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "invalid_id" });
    return;
  }
  try {
    const rows = await db
      .delete(customerReviews)
      .where(and(eq(customerReviews.id, id.data), eq(customerReviews.status, "approved")))
      .returning({ id: customerReviews.id });
    if (!rows.length) {
      res.status(404).json({ error: "published_review_not_found" });
      return;
    }
    res.json({ status: "deleted" });
  } catch {
    res.status(503).json({ error: "reviews_unavailable" });
  }
});

export default router;
