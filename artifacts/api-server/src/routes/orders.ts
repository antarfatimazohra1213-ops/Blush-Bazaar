import { createHash, createHmac, randomBytes } from "node:crypto";
import { Router, type IRouter, type Request, type RequestHandler } from "express";
import { and, asc, desc, eq, gte, ilike, inArray, sql } from "drizzle-orm";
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
import {
  customerOrderStatusEvents,
  customerOrders,
  type CustomerOrderStatusEvent,
} from "@workspace/db/schema";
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
  return `CEL-${randomBytes(10).toString("hex").toUpperCase()}`;
}

type OrderStatus = typeof customerOrders.$inferSelect.status;
type StatusHistoryItem = Pick<CustomerOrderStatusEvent, "status" | "changedAt">;

const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "rejected"],
  accepted: ["processing"],
  processing: ["completed"],
  rejected: [],
  completed: [],
};

export function canTransitionOrderStatus(current: OrderStatus, next: OrderStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[current].includes(next);
}

function responseOrder(
  order: typeof customerOrders.$inferSelect,
  statusHistory: StatusHistoryItem[],
) {
  return {
    id: order.id,
    reference: order.reference,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    items: order.items,
    knownSubtotalDzd: order.knownSubtotalDzd,
    requestedTotalDzd: order.requestedTotalDzd,
    unpricedCount: order.unpricedCount,
    paymentMethod: order.paymentMethod,
    note: order.note,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    statusHistory,
  };
}

function currentStatusFallback(order: typeof customerOrders.$inferSelect): StatusHistoryItem[] {
  return [{ status: order.status, changedAt: order.updatedAt }];
}

function statusHistoryByOrder(
  orderIds: string[],
  events: CustomerOrderStatusEvent[],
): Map<string, StatusHistoryItem[]> {
  const history = new Map<string, StatusHistoryItem[]>();
  for (const id of orderIds) history.set(id, []);
  for (const event of events) {
    history.get(event.orderId)?.push({ status: event.status, changedAt: event.changedAt });
  }
  return history;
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
            paymentMethod: parsed.data.paymentMethod,
            note: note || null,
            trackingTokenHash,
            clientHash,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        if (order) {
          await tx.insert(customerOrderStatusEvents).values({
            orderId: order.id,
            status: "pending",
            changedAt: now,
            changedBy: null,
          });
        }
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
          createdAt: customerOrders.createdAt,
          items: customerOrders.items,
          knownSubtotalDzd: customerOrders.knownSubtotalDzd,
          requestedTotalDzd: customerOrders.requestedTotalDzd,
          unpricedCount: customerOrders.unpricedCount,
          paymentMethod: customerOrders.paymentMethod,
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
      const events = await db
        .select({
          status: customerOrderStatusEvents.status,
          changedAt: customerOrderStatusEvents.changedAt,
        })
        .from(customerOrderStatusEvents)
        .innerJoin(customerOrders, eq(customerOrderStatusEvents.orderId, customerOrders.id))
        .where(and(
          eq(customerOrders.reference, path.data.reference),
          eq(customerOrders.trackingTokenHash, hashToken(header.data["X-Order-Access-Token"])),
        ))
        .orderBy(asc(customerOrderStatusEvents.changedAt));
      res.json(GetCustomerOrderStatusResponse.parse({
        ...order,
        statusHistory: events.length
          ? events
          : [{ status: order.status, changedAt: order.updatedAt }],
      }));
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
    const search = query.data.search?.trim();
    const escapedSearch = search?.replace(/[\\%_]/g, "\\$&");
    const filters = [
      ...(status ? [eq(customerOrders.status, status)] : []),
      ...(escapedSearch ? [ilike(customerOrders.reference, `%${escapedSearch}%`)] : []),
    ];
    const filter = filters.length ? and(...filters) : undefined;
    const offset = (page - 1) * ADMIN_PAGE_SIZE;

    try {
      const [allOrdersCount] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(customerOrders);
      const [filteredCount] = filter
        ? await db
          .select({ count: sql<number>`count(*)::int` })
          .from(customerOrders)
          .where(filter)
        : [allOrdersCount];
      const rows = filter
        ? await db
          .select()
          .from(customerOrders)
          .where(filter)
          .orderBy(desc(customerOrders.createdAt))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset)
        : await db
          .select()
          .from(customerOrders)
          .orderBy(desc(customerOrders.createdAt))
          .limit(ADMIN_PAGE_SIZE)
          .offset(offset);
      const events = rows.length
        ? await db
          .select()
          .from(customerOrderStatusEvents)
          .where(inArray(customerOrderStatusEvents.orderId, rows.map((order) => order.id)))
          .orderBy(asc(customerOrderStatusEvents.changedAt))
        : [];
      const histories = statusHistoryByOrder(rows.map((order) => order.id), events);
      const filteredTotal = Number(filteredCount?.count ?? 0);

      res.json(GetAdminOrdersResponse.parse({
        totalOrders: Number(allOrdersCount?.count ?? 0),
        page,
        pageSize: ADMIN_PAGE_SIZE,
        totalPages: Math.max(1, Math.ceil(filteredTotal / ADMIN_PAGE_SIZE)),
        orders: rows.map((order) => {
          const history = histories.get(order.id) ?? [];
          return responseOrder(order, history.length ? history : currentStatusFallback(order));
        }),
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
      const updated = await db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(customerOrders)
          .where(eq(customerOrders.id, path.data.id))
          .for("update")
          .limit(1);
        if (!current) return { kind: "not_found" as const };
        if (current.status !== body.data.status && !canTransitionOrderStatus(current.status, body.data.status)) {
          return { kind: "invalid_transition" as const };
        }
        const [existingHistory] = await tx
          .select({ id: customerOrderStatusEvents.id })
          .from(customerOrderStatusEvents)
          .where(eq(customerOrderStatusEvents.orderId, current.id))
          .limit(1);
        if (!existingHistory) {
          await tx.insert(customerOrderStatusEvents).values({
            orderId: current.id,
            status: current.status,
            changedAt: current.updatedAt,
            changedBy: current.statusUpdatedBy,
          });
        }

        let order = current;
        if (current.status !== body.data.status) {
          const now = new Date();
          const [saved] = await tx
            .update(customerOrders)
            .set({
              status: body.data.status,
              updatedAt: now,
              statusUpdatedBy: res.locals.storeAdminUserId ?? null,
            })
            .where(eq(customerOrders.id, path.data.id))
            .returning();
          if (!saved) return { kind: "not_found" as const };
          order = saved;
          await tx.insert(customerOrderStatusEvents).values({
            orderId: order.id,
            status: body.data.status,
            changedAt: now,
            changedBy: res.locals.storeAdminUserId ?? null,
          });
        }
        const history = await tx
          .select({
            status: customerOrderStatusEvents.status,
            changedAt: customerOrderStatusEvents.changedAt,
          })
          .from(customerOrderStatusEvents)
          .where(eq(customerOrderStatusEvents.orderId, order.id))
          .orderBy(asc(customerOrderStatusEvents.changedAt));
        return { kind: "updated" as const, order, history };
      });

      if (updated.kind === "not_found") {
        res.status(404).json({ error: "order_not_found" });
        return;
      }
      if (updated.kind === "invalid_transition") {
        res.status(409).json({ error: "invalid_status_transition" });
        return;
      }
      const history = updated.history.length
        ? updated.history
        : currentStatusFallback(updated.order);
      res.json(UpdateAdminOrderStatusResponse.parse({
        order: responseOrder(updated.order, history),
      }));
    } catch {
      req.log?.error("Failed to update customer order status");
      res.status(503).json({ error: "orders_unavailable" });
    }
  });

  return router;
}

export default createOrdersRouter();
