import { AppError } from "../../shared/errors/AppError.ts";
import type { CreateFeedbackInput } from "./feedback.types.ts";

export function validateCreateFeedback(body: unknown): CreateFeedbackInput {
  if (!body || typeof body !== "object") {
    throw new AppError(400, "Invalid feedback payload.");
  }

  const record = body as Record<string, unknown>;
  const rating = Number(record.rating);
  const relatedRequestId =
    typeof record.relatedRequestId === "string"
      ? record.relatedRequestId.trim()
      : "";
  const title = typeof record.title === "string" ? record.title.trim() : "";
  const message =
    typeof record.message === "string" ? record.message.trim() : "";

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, "Rating must be an integer between 1 and 5.");
  }

  if (!title || title.length < 3 || title.length > 120) {
    throw new AppError(400, "Summary title must be 3–120 characters.");
  }

  if (!message || message.length < 5 || message.length > 1000) {
    throw new AppError(400, "Detailed feedback must be 5–1000 characters.");
  }

  return {
    rating,
    relatedRequestId: relatedRequestId || undefined,
    title,
    message,
  };
}
