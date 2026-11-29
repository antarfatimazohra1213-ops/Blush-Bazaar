import { Router, type IRouter } from "express";
import healthRouter from "./health";
import reviewsRouter from "./reviews";
import walletRouter from "./wallet";

const router: IRouter = Router();

router.use(healthRouter);
router.use(reviewsRouter);
router.use(walletRouter);

export default router;
