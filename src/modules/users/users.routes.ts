import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
} from "../../shared/middleware/auth.ts";
import {
  getMyProfileController,
  updateMyProfileController,
} from "./users.controller.ts";

const usersRouter = Router();

usersRouter.get("/me", requireAuth, requireActiveUser, getMyProfileController);
usersRouter.patch("/me", requireAuth, requireActiveUser, updateMyProfileController);

export default usersRouter;
