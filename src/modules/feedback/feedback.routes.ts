import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
  requireRole,
} from "../../shared/middleware/auth.ts";
import {
  createFeedbackController,
  deleteFeedbackController,
  getAllFeedbackController,
  getMyFeedbackController,
  getPublicFeedbackController,
} from "./feedback.controller.ts";

const feedbackRouter = Router();

feedbackRouter.get("/", getPublicFeedbackController);
feedbackRouter.get("/mine", requireAuth, getMyFeedbackController);
feedbackRouter.get(
  "/all",
  requireAuth,
  requireRole("admin"),
  getAllFeedbackController
);
feedbackRouter.post(
  "/",
  requireAuth,
  requireActiveUser,
  createFeedbackController
);
feedbackRouter.delete(
  "/:id",
  requireAuth,
  requireActiveUser,
  deleteFeedbackController
);

export default feedbackRouter;
