import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../errors/AppError.ts";
import { validateToken } from "./tokenVerify.ts";

export type UserRole = "donor" | "user" | "volunteer" | "admin";
export type UserStatus = "active" | "blocked";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface DbUserDoc {
  _id?: ObjectId | string;
  id?: string;
  email?: string;
  name?: string;
  role?: string;
  status?: string;
}

function normalizeRole(value: unknown): UserRole {
  if (
    value === "donor" ||
    value === "user" ||
    value === "volunteer" ||
    value === "admin"
  ) {
    return value;
  }
  return "donor";
}

function normalizeStatus(value: unknown): UserStatus {
  return value === "blocked" ? "blocked" : "active";
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    next(new AppError(401, "Unauthorized: missing bearer token."));
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    next(new AppError(401, "Unauthorized: missing bearer token."));
    return;
  }

  try {
    const payload = await validateToken(token);
    const claimId =
      typeof payload.sub === "string"
        ? payload.sub
        : typeof payload.id === "string"
          ? payload.id
          : "";
    const claimEmail =
      typeof payload.email === "string" ? payload.email : "";

    if (!claimId && !claimEmail) {
      next(new AppError(401, "Unauthorized: invalid token claims."));
      return;
    }

    const db = getDb();
    const users = db.collection<DbUserDoc>("user");

    const idFilter: Record<string, unknown>[] = [];
    if (claimId) {
      idFilter.push({ id: claimId });
      if (ObjectId.isValid(claimId)) {
        idFilter.push({ _id: new ObjectId(claimId) });
      }
    }
    if (claimEmail) {
      idFilter.push({ email: claimEmail });
    }

    const dbUser = await users.findOne({ $or: idFilter });

    req.user = {
      id: claimId || String(dbUser?._id ?? ""),
      email: dbUser?.email ?? claimEmail,
      name:
        dbUser?.name ??
        (typeof payload.name === "string" ? payload.name : "Donor"),
      role: normalizeRole(dbUser?.role ?? payload.role),
      status: normalizeStatus(dbUser?.status ?? payload.status),
    };

    next();
  } catch {
    next(new AppError(401, "Unauthorized: invalid or expired token."));
  }
}

export function requireActiveUser(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    next(new AppError(401, "Unauthorized."));
    return;
  }

  if (req.user.status === "blocked") {
    next(
      new AppError(
        403,
        "Your account is blocked and cannot perform this action."
      )
    );
    return;
  }

  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "Unauthorized."));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, "Forbidden: insufficient permissions."));
      return;
    }

    next();
  };
}
