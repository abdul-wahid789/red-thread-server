import { AppError } from "../../shared/errors/AppError.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
} from "../donation-requests/donation-requests.types.ts";
import type { UpdateUserProfileInput } from "./users.types.ts";

function requireText(
  body: Record<string, unknown>,
  key: string,
  label: string
): string {
  const value = body[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AppError(400, `${label} is required.`);
  }
  return value.trim();
}

export function validateUpdateProfile(rawBody: unknown): UpdateUserProfileInput {
  if (!rawBody || typeof rawBody !== "object") {
    throw new AppError(400, "Request body must be a JSON object.");
  }

  const body = rawBody as Record<string, unknown>;
  const name = requireText(body, "name", "Full name");
  if (name.length < 2) {
    throw new AppError(400, "Full name must be at least 2 characters.");
  }

  const bloodGroup = requireText(body, "bloodGroup", "Blood group");
  if (!BLOOD_GROUPS.includes(bloodGroup as BloodGroup)) {
    throw new AppError(
      400,
      `Blood group must be one of: ${BLOOD_GROUPS.join(", ")}.`
    );
  }

  const district = requireText(body, "district", "District");
  const upazila = requireText(body, "upazila", "Upazila");

  let image: string | undefined;
  if (typeof body.image === "string" && body.image.trim().length > 0) {
    image = body.image.trim();
  }

  let phone: string | undefined;
  if (typeof body.phone === "string") {
    phone = body.phone.trim();
  }

  return {
    name,
    image,
    phone,
    bloodGroup: bloodGroup as BloodGroup,
    district,
    upazila,
  };
}
