import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  createFeedback,
  deleteFeedback,
  getAllFeedbackForAdmin,
  getMyFeedback,
  getPublicFeedback,
} from "./feedback.service.ts";
import { validateCreateFeedback } from "./feedback.validation.ts";

export async function getPublicFeedbackController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = Math.min(12, Math.max(1, Number(req.query.limit ?? 6) || 6));
    const items = await getPublicFeedback(limit);
    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyFeedbackController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }
    const items = await getMyFeedback(req.user);
    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllFeedbackController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const items = await getAllFeedbackForAdmin();
    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
}

export async function createFeedbackController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }
    const input = validateCreateFeedback(req.body);
    const created = await createFeedback(input, req.user);
    res.status(201).json({
      success: true,
      message: "Thank you for your feedback!",
      data: created,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteFeedbackController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }
    const id = String(req.params.id ?? "");
    const result = await deleteFeedback(id, req.user);
    res.status(200).json({
      success: true,
      message: "Feedback removed.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
