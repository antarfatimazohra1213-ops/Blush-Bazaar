import { Router, type IRouter, type RequestHandler } from "express";
import healthRouter from "./health";
import reviewsRouter from "./reviews";
import { createOrdersRouter } from "./orders";
import { requireStoreAdmin } from "../middlewares/storeAdmin";
import type { OrderEmailEvent, OrderStatusEmailData } from "../lib/order-status-email";
import { adminPushNotificationDependencies, type AdminPushNotificationDependencies } from "../lib/admin-push-notifications";
import { createBannersRouter } from "./banners";

export function createApiRouter(
  adminGuard: RequestHandler = requireStoreAdmin,
  emailSender?: (order: OrderStatusEmailData, event: OrderEmailEvent) => Promise<void>,
  pushNotifications: AdminPushNotificationDependencies = adminPushNotificationDependencies,
): IRouter {
  const router: IRouter = Router();

  router.use(healthRouter);
  router.use("/admin", adminGuard);
  router.get("/admin/access", (_req, res) => {
    res.json({ authorized: true });
  });
  router.use(reviewsRouter);
  router.use(createOrdersRouter(adminGuard, emailSender, pushNotifications));
  router.use(createBannersRouter(adminGuard));

  return router;
}

export default createApiRouter();
