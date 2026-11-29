import { Router, type IRouter, type RequestHandler } from "express";
import healthRouter from "./health";
import reviewsRouter from "./reviews";
import { requireStoreAdmin } from "../middlewares/storeAdmin";

export function createApiRouter(adminGuard: RequestHandler = requireStoreAdmin): IRouter {
  const router: IRouter = Router();

  router.use(healthRouter);
  router.use("/admin", adminGuard);
  router.get("/admin/access", (_req, res) => {
    res.json({ authorized: true });
  });
  router.use(reviewsRouter);

  return router;
}

export default createApiRouter();
