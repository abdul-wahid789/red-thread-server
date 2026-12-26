import "dotenv/config";
import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { connectDB } from "./config/db.ts";
import dashboardRouter from "./modules/dashboard/dashboard.routes.ts";
import aiRouter from "./modules/ai/ai.routes.ts";
import appealsRouter from "./modules/appeals/appeals.routes.ts";
import contactRouter from "./modules/contact/contact.routes.ts";
import donationRequestsRouter from "./modules/donation-requests/donation-requests.routes.ts";
import donorsRouter from "./modules/donors/donors.routes.ts";
import feedbackRouter from "./modules/feedback/feedback.routes.ts";
import fundingRouter from "./modules/funding/funding.routes.ts";
import usersRouter from "./modules/users/users.routes.ts";
import {
  errorHandler,
  notFoundHandler,
} from "./shared/middleware/errorHandler.ts";

const allowedOrigins = (
  process.env.CLIENT_URL ?? "http://localhost:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app: Express = express();

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.json({ ok: true, service: "red-thread-server" });
});

app.use("/api", async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

app.use("/api/v1/ai", aiRouter);
app.use("/api/v1/appeals", appealsRouter);
app.use("/api/v1/contact", contactRouter);
app.use("/api/v1/dashboard", dashboardRouter);
app.use("/api/v1/donation-requests", donationRequestsRouter);
app.use("/api/v1/donors", donorsRouter);
app.use("/api/v1/feedback", feedbackRouter);
app.use("/api/v1/funding", fundingRouter);
app.use("/api/v1/users", usersRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
