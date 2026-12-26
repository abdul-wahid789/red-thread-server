import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  getMyLatestAppeal,
  listUnblockAppeals,
  reviewUnblockAppeal,
  submitUnblockAppeal,
} from "./appeals.service.ts";
import type { AppealStatus } from "./appeals.types.ts";

export async function submitAppealController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Unauthorized.");
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reason = typeof body.reason === "string" ? body.reason : "";
    const explanation =
      typeof body.explanation === "string" ? body.explanation : "";

    const created = await submitUnblockAppeal(req.user, { reason, explanation });
    res.status(201).json({
      success: true,
      message: "Unblock appeal submitted for admin review.",
      data: created,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyAppealController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Unauthorized.");
    const appeal = await getMyLatestAppeal(req.user);
    res.status(200).json({
      success: true,
      data: appeal,
    });
  } catch (error) {
    next(error);
  }
}

export async function listAppealsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.trim() : "";
    const status: AppealStatus | undefined =
      rawStatus === "pending" ||
      rawStatus === "approved" ||
      rawStatus === "rejected"
        ? rawStatus
        : undefined;

    if (rawStatus && !status) {
      throw new AppError(
        400,
        "Status filter must be 'pending', 'approved', or 'rejected'."
      );
    }

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10) || 10));
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;

    const data = await listUnblockAppeals({
      status,
      q: q || undefined,
      page,
      limit,
    });

    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function reviewAppealController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Unauthorized.");
    const id = String(req.params.id ?? "");
    const body = (req.body ?? {}) as Record<string, unknown>;
    const decision = body.decision;
    const adminNote =
      typeof body.adminNote === "string" ? body.adminNote : undefined;

    if (decision !== "approve" && decision !== "reject") {
      throw new AppError(400, "Decision must be 'approve' or 'reject'.");
    }

    const updated = await reviewUnblockAppeal(id, decision, adminNote, req.user);
    res.status(200).json({
      success: true,
      message:
        decision === "approve"
          ? "Appeal approved and user account unblocked."
          : "Appeal rejected.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}
