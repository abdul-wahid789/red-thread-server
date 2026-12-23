import { Router } from "express";
import { searchDonorsController } from "./donors.controller.ts";

const donorsRouter = Router();

donorsRouter.get("/search", searchDonorsController);

export default donorsRouter;
