import { createHash, createHmac, randomBytes } from "node:crypto";
import { Router, type IRouter, type Request, type RequestHandler } from "express";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  CreateCustomerOrderBody,
  CreateCustomerOrderResponse,
  GetAdminOrdersQueryParams,
  GetAdminOrdersResponse,
  GetAdminOrderSummaryResponse,
  GetCustomerOrderStatusHeader,
  GetCustomerOrderStatusParams,
  GetCustomerOrderStatusResponse,
  UpdateAdminOrderStatusBody,
  UpdateAdminOrderStatusParams,
  UpdateAdminOrderStatusResponse,
} from "@workspace/api-zod";
import { db } from "@workspace/db";
import { customerOrders } from "@workspace/db/schema";
import { requireStoreAdmin, sameOrigin } from "../middlewares/storeAdmin";

const HOUR_MS = 60 * 60 * 1000;
const MAX_ORDER_REQUESTS_PER_HOUR = 10;
const ADMIN_PAGE_SIZE = 50;
const MAX_DZD = 2_147_483_647;
const SECRET_LIKE_INPUT = /password|passcode|mot de passe|otp|one[- ]?time|verification code|login code|token|كلمة (?:ال)?(?:مرور|سر)|رمز التحقق|رمز الدخول/i;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function makeReference(): string {
  return `CEL-${randomBytes(8).toString("hex").toUpperCase()}`;
}

function responseOrder(order: typeof customerOrders.$inferSelect) {
  return {
    id: order.id,
    reference: order.reference,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    items: order.items,
    knownSubtotalDzd: order.knownSubtotalDzd,
    requestedTotalDzd: order.requestedTotalDzd,
    unpricedCount: order.unpricedCount,
    note: order.note,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function clientFingerprint(req: Request, secret: string): string {
  const address = req.ip || req.socket.remoteAddress || "unknown";
  return createHmac("sha256", secret).update(address).digest("hex");
}

function inputHasConsistentEstimate(input: ReturnType<typeof CreateCustomerOrderBody.parse>): boolean {
  let knownSubtotal = 0;
  let unpricedCount = 0;

  for (const item of input.items) {
    if (!/^[a-z0-9-]+$/i.test(item.gameSlug)) return false;
    if (SECRET_LIKE_INPUT.test(item.playerId)) return false;
    if (item.unitDzd === null) {
      if (item.lineTotalDzd !== null) return false;
      unpricedCount += 1;
      continue;
    }
    const expectedLineTotal = item.unitDzd * item.quantity;
    if (!Number.isSafeInteger(expectedLineTotal) || item.lineTotalDzd !== expectedLineTotal) return false;
    knownSubtotal += expectedLineTotal;
    if (knownSubtotal > MAX_DZD) return false;
  }

  return knownSubtotal === input.knownSubtotalDzd
    && unpricedCount === input.unpricedCount
    && (unpricedCount > 0
      ? input.requestedTotalDzd === null
      : input.requestedTotalDzd === knownSubtotal);
}

export function createOrdersRouter(adminGuard: RequestHandler = requireStoreAdmin): IRouter {
  const router: IRouter = Router();

  router.post("/orders", async (req, res): Promise<void> => {
    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    const parsed = CreateCustomerOrderBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_order" });
      return;
    }
    if (parsed.data.website) {
      res.status(202).json({ status: "pending" });
      return;
    }

    const sessionSecret = process.env.SESSION_SECRET;
    if (!sessionSecret) {
      res.status(503).json({ error: "orders_unavailable" });
      return;
    }

    const customerName = "Customer";
    const customerPhone = parsed.data.customerPhone.trim();
    const phoneDigits = customerPhone.replace(/\D/g, "");
    const note = parsed.data.note.trim();
    const invalidPhone = customerPhone.length > 0
      && (
        phoneDigits.length < 8
        || phoneDigits.length > 15
        || !/^\+?[0-9 ()-]{8,24}$/.test(customerPhone)
      );
    if (
      invalidPhone
      || SECRET_LIKE_INPUT.test(note)
      || !inputHasConsistentEstimate(parsed.data)
    ) {
      res.status(400).json({ error: "invalid_order" });
      return;
    }

    const trackingToken = randomBytes(32).toString("base64url");
    const trackingTokenHash = hashToken(trackingToken);
    const clientHash = clientFingerprint(req, sessionSecret);
    const reference = makeReference();
    const now = new Date();
    const cutoff = new Date(now.getTime() - HOUR_MS);

    try {
      const created = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${clientHash})::bigint)`);
        const [rate] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(customerOrders)
          .where(and(
            eq(customerOrders.clientHash, clientHash),
            gte(customerOrders.createdAt, cutoff),
          ));
        if (Number(rate?.count ?? 0) >= MAX_ORDER_REQUESTS_PER_HOUR) {
          return { limited: true as const };
        }

        const [order] = await tx
          .insert(customerOrders)
          .values({
            reference,
            customerName,
            customerPhone,
            items: parsed.data.items,
            knownSubtotalDzd: parsed.data.knownSubtotalDzd,
            requestedTotalDzd: parsed.data.requestedTotalDzd,
            unpricedCount: parsed.data.unpricedCount,
            note: note || null,
            trackingTokenHash,
            clientHash,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return { limited: false as const, order };
      });

      if (created.limited) {
        res.status(429).json({ error: "too_many_orders" });
        return;
      }
      if (!created.order) {
        res.status(503).json({ error: "orders_unavailable" });
        return;
      }

      res.setHeader("Cache-Control", "no-store");
      res.status(201).json(CreateCustomerOrderResponse.parse({
        id: created.order.id,
        reference: created.order.reference,
        status: created.order.status,
        trackingToken,
      }));
    } catch {
      req.log?.error("Failed to create customer order");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.get("/orders/:reference/status", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    if (!sameOrigin(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    const path = GetCustomerOrderStatusParams.safeParse({
      reference: typeof req.params.reference === "string" ? req.params.reference : "",
    });
    const header = GetCustomerOrderStatusHeader.safeParse({
      "X-Order-Access-Token": req.get("X-Order-Access-Token") ?? "",
    });
    if (!path.success || !header.success) {
      res.status(404).json({ error: "order_not_found" });
      return;
    }

    try {
      const [order] = await db
        .select({
          reference: customerOrders.reference,
          status: customerOrders.status,
          updatedAt: customerOrders.updatedAt,
        })
        .from(customerOrders)
        .where(and(
          eq(customerOrders.reference, path.data.reference),
          eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
        ))
        .limit(1);
      if (!order) {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      res.json(GetCustomerOrderStatusResponse.parse(order));
    } catch {
      req.log?.error("Failed to load customer order status");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.use("/admin", adminGuard);

  router.get("/admin/orders/summary", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const [aggregate] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(customerOrders);
      res.json(GetAdminOrderSummaryResponse.parse({ totalOrders: Number(aggregate?.count ?? 0) }));
    } catch {
      req.log?.error("Failed to load customer order count");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.get("/admin/orders", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const query = GetAdminOrdersQueryParams.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: "invalid_query" });
      return;
    }

    const { page, status } = query.data;
    const statusFilter = status ? eq(customerOrders.status, status) : undefined;
    const offset = (page - 1) * ADMIN_PAGE_SIZE;

    try {
      const [allOrdersCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(customerOrders);
      const [filteredCount] = statusFilter
        ? await db
          .select({ count: sql<number>`count(*)::int` })
          .from(customerOrders)
          .where(statusFilter)
        : [allOrdersCount];
      const rows = statusFilter
        ? await db
          .select()
          .from(customerOrders)
          .where(statusFilter)
          .orderBy(desc(customerOrders.createdAt))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset)
        : await db
          .select()
          .from(customerOrders)
          .orderBy(desc(customerOrders.createdAt))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset);
      const filteredTotal = Number(filteredCount?.count ?? 0);

      res.json(GetAdminOrdersResponse.parse({
        totalOrders: Number(allOrdersCount?.count ?? 0),
        page,
        pageSize: ADMIN_PAGE_SIZE,
        totalPages: Math.max(1, Math.ceil(filteredTotal / ADMIN_PAGE_SIZE)),
        orders: rows.map(responseOrder),
      }));
    } catch {
      req.log?.error("Failed to load customer orders");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  router.patch("/admin/orders/:id", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    const path = UpdateAdminOrderStatusParams.safeParse({ id: req.params.id });
    const body = UpdateAdminOrderStatusBody.safeParse(req.body);
    if (!path.success || !body.success) {
      res.status(400).json({ error: "invalid_order_update" });
      return;
    }

    try {
      const [order] = await db
        .update(customerOrders)
        .set({
          status: body.data.status,
          updatedAt: new Date(),
          statusUpdatedBy: res.locals.storeAdminUserId ?? null,
        })
        .where(eq(customerOrders.id, path.data.id))
        .returning();
      if (!order) {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      res.json(UpdateAdminOrderStatusResponse.parse({ order: responseOrder(order) }));
    } catch {
      req.log?.error("Failed to update customer order status");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  return router;
}

export default createOrdersRouter();
