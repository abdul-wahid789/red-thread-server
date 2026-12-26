import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import {
  getMyAppealController,
  listAppealsController,
  reviewAppealController,
  submitAppealController,
} from "./appeals.controller.ts";

const appealsRouter = Router();

// Blocked users can submit and view their own appeal without requireActiveUser
appealsRouter.post("/", requireAuth, submitAppealController);
appealsRouter.get("/me", requireAuth, getMyAppealController);

// Admin-only appeal management
appealsRouter.get(
  "/",
  requireAuth,
  requireActiveUser,
  requireRole("admin"),
  listAppealsController
);
appealsRouter.patch(
  "/:id",
  requireAuth,
  requireActiveUser,
  requireRole("admin"),
  reviewAppealController
);

export default appealsRouter;
