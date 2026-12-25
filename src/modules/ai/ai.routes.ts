import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
} from "../../shared/middleware/auth.ts";
import { aiChatController, aiExecuteController } from "./ai.controller.ts";

const aiRouter = Router();

aiRouter.post("/chat", requireAuth, requireActiveUser, aiChatController);
aiRouter.post("/execute", requireAuth, requireActiveUser, aiExecuteController);

export default aiRouter;
