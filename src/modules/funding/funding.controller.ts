import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  createFundingCheckout,
  listFundingRecords,
  verifyFundingSession,
} from "./funding.service.ts";

export async function listFundingController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await listFundingRecords();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function createFundingCheckoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const amount = Number((req.body as { amount?: unknown })?.amount);
    const data = await createFundingCheckout(amount, req.user);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyFundingController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const sessionId = String(
      (req.body as { sessionId?: unknown })?.sessionId ?? ""
    ).trim();
    const record = await verifyFundingSession(sessionId, req.user);

    res.status(200).json({
      success: true,
      data: record,
    });
  } catch (error) {
    next(error);
  }
}
