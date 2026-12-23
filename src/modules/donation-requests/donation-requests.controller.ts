import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { createDonationRequest } from "./donation-requests.service.ts";
import { validateCreateDonationRequest } from "./donation-requests.validation.ts";

export async function createDonationRequestController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const input = validateCreateDonationRequest(req.body);
    const created = await createDonationRequest(input, req.user);

    res.status(201).json({
      success: true,
      message: "Donation request created.",
      data: created,
    });
  } catch (error) {
    next(error);
  }
}
