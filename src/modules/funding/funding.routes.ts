import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
} from "../../shared/middleware/auth.ts";
import {
  createFundingCheckoutController,
  listFundingController,
  verifyFundingController,
} from "./funding.controller.ts";

const fundingRouter = Router();

fundingRouter.get("/", requireAuth, requireActiveUser, listFundingController);
fundingRouter.post(
  "/checkout",
  requireAuth,
  requireActiveUser,
  createFundingCheckoutController
);
fundingRouter.post(
  "/verify",
  requireAuth,
  requireActiveUser,
  verifyFundingController
);

export default fundingRouter;
