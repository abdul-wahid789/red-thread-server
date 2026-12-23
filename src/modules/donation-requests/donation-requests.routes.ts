import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import {
  createDonationRequestController,
  deleteDonationRequestController,
  updateDonationRequestStatusController,
} from "./donation-requests.controller.ts";

const donationRequestsRouter = Router();

donationRequestsRouter.post(
  "/",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  createDonationRequestController
);

donationRequestsRouter.patch(
  "/:id/status",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  updateDonationRequestStatusController
);

donationRequestsRouter.delete(
  "/:id",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "admin"),
  deleteDonationRequestController
);

export default donationRequestsRouter;
