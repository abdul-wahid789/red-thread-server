import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  createDonationRequest,
  deleteDonationRequest,
  updateDonationRequestStatus,
} from "./donation-requests.service.ts";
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

export async function updateDonationRequestStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const id = String(req.params.id ?? "");
    const status = (req.body as { status?: unknown })?.status;

    if (status !== "done" && status !== "canceled") {
      throw new AppError(400, "Status must be 'done' or 'canceled'.");
    }

    const updated = await updateDonationRequestStatus(id, status, req.user);
    res.status(200).json({
      success: true,
      message: "Donation status updated.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteDonationRequestController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const id = String(req.params.id ?? "");
    const result = await deleteDonationRequest(id, req.user);
    res.status(200).json({
      success: true,
      message: "Donation request deleted.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
