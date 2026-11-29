import { Router, type IRouter, type RequestHandler } from "express";
import healthRouter from "./health";
import reviewsRouter from "./reviews";
import walletRouter from "./wallet";
import { requireStoreAdmin } from "../middlewares/storeAdmin";

export function createApiRouter(adminGuard: RequestHandler = requireStoreAdmin): IRouter {
  const router: IRouter = Router();

  router.use(healthRouter);
  router.use("/admin", adminGuard);
  router.use(reviewsRouter);
  router.use(walletRouter);

  return router;
}

export default createApiRouter();
