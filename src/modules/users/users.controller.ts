import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
} from "../donation-requests/donation-requests.types.ts";
import {
  getMyProfile,
  listAllUsers,
  updateMyProfile,
  updateUserByAdmin,
  updateUserRoleByAdmin,
  updateUserStatusByAdmin,
} from "./users.service.ts";
import type { AdminUpdateUserInput } from "./users.types.ts";
import { validateUpdateProfile } from "./users.validation.ts";

export async function listAllUsersController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.trim() : "";
    const status =
      rawStatus === "active" || rawStatus === "blocked"
        ? rawStatus
        : undefined;

    if (rawStatus && !status) {
      throw new AppError(400, "Status filter must be 'active' or 'blocked'.");
    }

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 10) || 10));
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;

    const data = await listAllUsers({ status, q: q || undefined, page, limit });
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function updateUserStatusController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Unauthorized.");
    const id = String(req.params.id ?? "");
    const status = (req.body as { status?: unknown })?.status;

    if (status !== "active" && status !== "blocked") {
      throw new AppError(400, "Status must be 'active' or 'blocked'.");
    }

    const updated = await updateUserStatusByAdmin(id, status, req.user);
    res.status(200).json({
      success: true,
      message: `User ${status === "blocked" ? "blocked" : "unblocked"}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateUserRoleController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Unauthorized.");
    const id = String(req.params.id ?? "");
    const rawRole = (req.body as { role?: unknown })?.role;
    const role = rawRole === "user" ? "donor" : rawRole;

    if (role !== "donor" && role !== "volunteer" && role !== "admin") {
      throw new AppError(400, "Role must be 'donor', 'volunteer', or 'admin'.");
    }

    const updated = await updateUserRoleByAdmin(id, role, req.user);
    res.status(200).json({
      success: true,
      message: `User role updated to ${role}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateUserByAdminController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, "Unauthorized.");
    const id = String(req.params.id ?? "");
    const body = (req.body ?? {}) as Record<string, unknown>;

    const input: AdminUpdateUserInput = {};
    if (typeof body.name === "string" && body.name.trim()) {
      input.name = body.name.trim();
    }
    if (typeof body.bloodGroup === "string") {
      const bg = body.bloodGroup.trim();
      if (bg && !BLOOD_GROUPS.includes(bg as BloodGroup)) {
        throw new AppError(400, "Invalid blood group.");
      }
      input.bloodGroup = bg as BloodGroup | "";
    }
    if (typeof body.district === "string") {
      input.district = body.district.trim();
    }
    if (typeof body.upazila === "string") {
      input.upazila = body.upazila.trim();
    }
    if (body.role !== undefined) {
      const r = body.role === "user" ? "donor" : body.role;
      if (r !== "donor" && r !== "volunteer" && r !== "admin") {
        throw new AppError(400, "Invalid role.");
      }
      input.role = r;
    }
    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "blocked") {
        throw new AppError(400, "Invalid status.");
      }
      input.status = body.status;
    }

    const updated = await updateUserByAdmin(id, input, req.user);
    res.status(200).json({
      success: true,
      message: "User updated.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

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
