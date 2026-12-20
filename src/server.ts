import "dotenv/config";
import cors from "cors";
import express, { type Express, type Request, type Response } from "express";

import { verifyJwt } from "./middleware/verifyJwt.ts";

const PORT = Number(process.env.PORT ?? 5000);
const allowedOrigins = (
  process.env.CORS_ORIGINS ?? "http://localhost:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app: Express = express();

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.send("Hello World!");
});

app.get("/api/ping", verifyJwt, (req: Request, res: Response) => {
  res.json({ ok: true, user: req.user });
});

app.listen(PORT, () => {
  console.log("Server running on port", PORT);
});
