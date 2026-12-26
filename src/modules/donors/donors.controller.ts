import type { NextFunction, Request, Response } from "express";
import {
  getDonorProfileDetails,
  searchPublicDonors,
} from "./donors.service.ts";

export async function searchDonorsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bloodGroup =
      typeof req.query.bloodGroup === "string"
        ? req.query.bloodGroup.trim()
        : undefined;
    const district =
      typeof req.query.district === "string"
        ? req.query.district.trim()
        : undefined;
    const upazila =
      typeof req.query.upazila === "string"
        ? req.query.upazila.trim()
        : undefined;

    const all = req.query.all === "true";

    const items = await searchPublicDonors({
      bloodGroup: bloodGroup || undefined,
      district: district || undefined,
      upazila: upazila || undefined,
      all,
    });

    res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDonorProfileController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id =
      typeof req.query.id === "string" ? req.query.id.trim() : undefined;
    const email =
      typeof req.query.email === "string" ? req.query.email.trim() : undefined;

    const data = await getDonorProfileDetails({
      id: id || undefined,
      email: email || undefined,
    });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}
