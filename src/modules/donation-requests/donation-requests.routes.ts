import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import { createDonationRequestController } from "./donation-requests.controller.ts";

const donationRequestsRouter = Router();

donationRequestsRouter.post(
  "/",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  createDonationRequestController
);

export default donationRequestsRouter;
