import { AppError } from "../../shared/errors/AppError.ts";
import type { SendContactMessageInput } from "./contact.types.ts";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContactInput(body: unknown): SendContactMessageInput {
  if (!body || typeof body !== "object") {
    throw new AppError(400, "Invalid contact request payload.");
  }

  const record = body as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const email = typeof record.email === "string" ? record.email.trim() : "";
  const subject =
    typeof record.subject === "string" ? record.subject.trim() : "";
  const message =
    typeof record.message === "string" ? record.message.trim() : "";

  if (!name || name.length < 2 || name.length > 100) {
    throw new AppError(400, "Please enter your name (2–100 characters).");
  }

  if (!email || !EMAIL_REGEX.test(email) || email.length > 160) {
    throw new AppError(400, "Please enter a valid email address.");
  }

  if (!subject || subject.length < 2 || subject.length > 160) {
    throw new AppError(400, "Please enter a subject (2–160 characters).");
  }

  if (!message || message.length < 5 || message.length > 3000) {
    throw new AppError(
      400,
      "Please enter a message between 5 and 3000 characters."
    );
  }

  return { name, email, subject, message };
}
