import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

import type { AuthUser } from "./verifyJwt.types.ts";

const jwksUrl = new URL(
  process.env.BETTER_AUTH_JWKS_URL ?? "http://localhost:3000/api/auth/jwks"
);
const issuer = (
  process.env.BETTER_AUTH_ISSUER ?? "http://localhost:3000"
).replace(/\/$/, "");
const audience = (
  process.env.BETTER_AUTH_AUDIENCE ?? issuer
).replace(/\/$/, "");

const jwks = createRemoteJWKSet(jwksUrl);

export async function verifyJwt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing bearer token" });
    return;
  }

  const token = authorization.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Missing bearer token" });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience });
    if (
      typeof payload.id !== "string" ||
      typeof payload.email !== "string" ||
      (payload.role !== "user" && payload.role !== "admin")
    ) {
      res.status(401).json({ error: "Invalid token claims" });
      return;
    }

    const user: AuthUser = {
      id: payload.id,
      email: payload.email,
      role: payload.role,
    };
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}
