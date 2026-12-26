import { Router } from "express";
import {
  requireActiveUser,
  requireAuth,
} from "../../shared/middleware/auth.ts";
import {
  getDonorProfileController,
  searchDonorsController,
} from "./donors.controller.ts";

const donorsRouter = Router();

donorsRouter.get("/search", searchDonorsController);
donorsRouter.get(
  "/profile",
  requireAuth,
  requireActiveUser,
  getDonorProfileController
);

export default donorsRouter;
