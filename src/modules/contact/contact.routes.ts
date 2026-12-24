import { Router } from "express";
import { sendContactMessageController } from "./contact.controller.ts";

const contactRouter = Router();

contactRouter.post("/", sendContactMessageController);

export default contactRouter;
