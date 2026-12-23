import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { getMyProfile, updateMyProfile } from "./users.service.ts";
import { validateUpdateProfile } from "./users.validation.ts";

export async function getMyProfileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const profile = await getMyProfile(req.user);
    res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMyProfileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const input = validateUpdateProfile(req.body);
    const updated = await updateMyProfile(req.user, input);

    res.status(200).json({
      success: true,
      message: "Profile updated.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}
