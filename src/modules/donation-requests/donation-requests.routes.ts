import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import {
  createDonationRequestController,
  deleteDonationRequestController,
  donateToRequestController,
  getDonationRequestByIdController,
  getMyDonationRequestsController,
  updateDonationRequestController,
  updateDonationRequestStatusController,
} from "./donation-requests.controller.ts";

const donationRequestsRouter = Router();

donationRequestsRouter.get(
  "/my",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  getMyDonationRequestsController
);

donationRequestsRouter.get(
  "/:id",
  requireAuth,
  requireActiveUser,
  getDonationRequestByIdController
);

donationRequestsRouter.post(
  "/",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  createDonationRequestController
);

donationRequestsRouter.patch(
  "/:id",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  updateDonationRequestController
);

donationRequestsRouter.post(
  "/:id/donate",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  donateToRequestController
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
