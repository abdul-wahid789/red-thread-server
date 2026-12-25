import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  createDonationRequest,
  deleteDonationRequest,
  donateToRequest,
  getAllDonationRequests,
  getDonationRequestById,
  getMyDonationRequests,
  getPublicDemandSummary,
  getPublicPendingRequests,
  updateDonationRequest,
  updateDonationRequestStatus,
} from "./donation-requests.service.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type DonationStatus,
} from "./donation-requests.types.ts";
import { validateCreateDonationRequest } from "./donation-requests.validation.ts";

const VALID_STATUSES: DonationStatus[] = [
  "pending",
  "inprogress",
  "done",
  "canceled",
];

export async function getPublicDemandSummaryController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getPublicDemandSummary();
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPublicPendingRequestsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawGroup =
      typeof req.query.bloodGroup === "string"
        ? req.query.bloodGroup.trim()
        : "";
    const bloodGroup =
      rawGroup && BLOOD_GROUPS.includes(rawGroup as BloodGroup)
        ? rawGroup
        : undefined;

    if (rawGroup && !bloodGroup) {
      throw new AppError(400, "Invalid blood group filter.");
    }

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 9) || 9));

    const data = await getPublicPendingRequests({ bloodGroup, page, limit });
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllDonationRequestsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.trim() : "";
    const status =
      rawStatus && VALID_STATUSES.includes(rawStatus as DonationStatus)
        ? (rawStatus as DonationStatus)
        : undefined;

    if (rawStatus && !status) {
      throw new AppError(400, "Invalid donation status filter.");
    }

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10) || 10));

    const data = await getAllDonationRequests({ status, page, limit });
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyDonationRequestsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.trim() : "";
    const status =
      rawStatus && VALID_STATUSES.includes(rawStatus as DonationStatus)
        ? (rawStatus as DonationStatus)
        : undefined;

    if (rawStatus && !status) {
      throw new AppError(400, "Invalid donation status filter.");
    }

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10) || 10));

    const data = await getMyDonationRequests(req.user, { status, page, limit });
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDonationRequestByIdController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = String(req.params.id ?? "");
    const doc = await getDonationRequestById(id);
    res.status(200).json({
      success: true,
      data: doc,
    });
  } catch (error) {
    next(error);
  }
}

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

export async function updateDonationRequestController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const id = String(req.params.id ?? "");
    const input = validateCreateDonationRequest(req.body);
    const updated = await updateDonationRequest(id, input, req.user);

    res.status(200).json({
      success: true,
      message: "Donation request updated.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function donateToRequestController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Unauthorized.");
    }

    const id = String(req.params.id ?? "");
    const rawPhone = (req.body as { donorPhone?: unknown } | undefined)?.donorPhone;
    let donorPhone: string | undefined;

    if (typeof rawPhone === "string" && rawPhone.trim().length > 0) {
      const trimmed = rawPhone.trim();
      if (!/^[+\d\s()-]{7,20}$/.test(trimmed)) {
        throw new AppError(400, "Please enter a valid contact phone number.");
      }
      donorPhone = trimmed;
    }

    const updated = await donateToRequest(id, req.user, donorPhone);

    res.status(200).json({
      success: true,
      message: "Donation pledge confirmed.",
      data: updated,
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
    const body = (req.body ?? {}) as {
      status?: unknown;
      donorName?: unknown;
      donorEmail?: unknown;
      donorPhone?: unknown;
    };
    const status = body.status;

    if (
      status !== "inprogress" &&
      status !== "done" &&
      status !== "canceled"
    ) {
      throw new AppError(
        400,
        "Status must be 'inprogress', 'done', or 'canceled'."
      );
    }

    const donorName =
      typeof body.donorName === "string" ? body.donorName.trim() : "";
    const donorEmail =
      typeof body.donorEmail === "string" ? body.donorEmail.trim() : "";
    const donorPhone =
      typeof body.donorPhone === "string" ? body.donorPhone.trim() : "";

    const updated = await updateDonationRequestStatus(
      id,
      status,
      req.user,
      donorName
        ? {
            donorName,
            ...(donorEmail ? { donorEmail } : {}),
            ...(donorPhone ? { donorPhone } : {}),
          }
        : undefined
    );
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
