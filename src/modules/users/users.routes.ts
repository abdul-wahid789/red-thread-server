import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import {
  getMyProfileController,
  listAllUsersController,
  updateMyProfileController,
  updateUserByAdminController,
  updateUserRoleController,
  updateUserStatusController,
} from "./users.controller.ts";

const usersRouter = Router();

usersRouter.get("/me", requireAuth, requireActiveUser, getMyProfileController);
usersRouter.patch("/me", requireAuth, requireActiveUser, updateMyProfileController);

usersRouter.get(
  "/",
  requireAuth,
  requireActiveUser,
  requireRole("admin"),
  listAllUsersController
);
usersRouter.patch(
  "/:id",
  requireAuth,
  requireActiveUser,
  requireRole("admin"),
  updateUserByAdminController
);
usersRouter.patch(
  "/:id/status",
  requireAuth,
  requireActiveUser,
  requireRole("admin"),
  updateUserStatusController
);
usersRouter.patch(
  "/:id/role",
  requireAuth,
  requireActiveUser,
  requireRole("admin"),
  updateUserRoleController
);

export default usersRouter;
