import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import { getDashboardOverviewController } from "./dashboard.controller.ts";

const dashboardRouter = Router();

dashboardRouter.get(
  "/overview",
  requireAuth,
  requireActiveUser,
  requireRole("donor", "user", "volunteer", "admin"),
  getDashboardOverviewController
);

export default dashboardRouter;
