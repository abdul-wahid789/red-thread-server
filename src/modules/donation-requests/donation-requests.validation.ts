import { AppError } from "../../shared/errors/AppError.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type CreateDonationRequestInput,
} from "./donation-requests.types.ts";

function requireString(body: Record<string, unknown>, key: string, label: string): string {
  const value = body[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AppError(400, `${label} is required.`);
  }
  return value.trim();
}

export function validateCreateDonationRequest(
  rawBody: unknown
): CreateDonationRequestInput {
  if (!rawBody || typeof rawBody !== "object") {
    throw new AppError(400, "Request body must be a JSON object.");
  }

  const body = rawBody as Record<string, unknown>;
  const bloodGroup = requireString(body, "bloodGroup", "Blood group");

  if (!BLOOD_GROUPS.includes(bloodGroup as BloodGroup)) {
    throw new AppError(
      400,
      `Blood group must be one of: ${BLOOD_GROUPS.join(", ")}.`
    );
  }

  const rawUnits = body.unitsNeeded;
  const unitsNeeded =
    rawUnits === undefined || rawUnits === null || rawUnits === ""
      ? 1
      : Number(rawUnits);

  if (!Number.isInteger(unitsNeeded) || unitsNeeded < 1 || unitsNeeded > 10) {
    throw new AppError(400, "Units needed must be a whole number from 1 to 10.");
  }

  return {
    recipientName: requireString(body, "recipientName", "Recipient name"),
    recipientDistrict: requireString(
      body,
      "recipientDistrict",
      "Recipient district"
    ),
    recipientUpazila: requireString(
      body,
      "recipientUpazila",
      "Recipient upazila"
    ),
    hospitalName: requireString(body, "hospitalName", "Hospital name"),
    fullAddress: requireString(body, "fullAddress", "Full address"),
    bloodGroup: bloodGroup as BloodGroup,
    unitsNeeded,
    donationDate: requireString(body, "donationDate", "Donation date"),
    donationTime: requireString(body, "donationTime", "Donation time"),
    requestMessage: requireString(body, "requestMessage", "Request message"),
  };
}
