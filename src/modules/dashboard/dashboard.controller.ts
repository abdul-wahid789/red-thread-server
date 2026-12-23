import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { getDashboardOverview } from "./dashboard.service.ts";

export async function getDashboardOverviewController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const overview = await getDashboardOverview(req.user);

    res.status(200).json({
      success: true,
      data: overview,
    });
  } catch (error) {
    next(error);
  }
}
