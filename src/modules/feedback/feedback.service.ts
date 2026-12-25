import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type { DonationRequestDocument } from "../donation-requests/donation-requests.types.ts";
import type {
  CreateFeedbackInput,
  FeedbackDocument,
  PublicFeedbackItem,
} from "./feedback.types.ts";

const COLLECTION = "feedbacks";

export async function getPublicFeedback(
  limit = 6
): Promise<PublicFeedbackItem[]> {
  const db = getDb();
  const docs = await db
    .collection<FeedbackDocument>(COLLECTION)
    .find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return docs.map((doc) => ({
    _id: String(doc._id),
    userName: doc.userName,
    userRole: doc.userRole,
    rating: doc.rating,
    relatedRequestId: doc.relatedRequestId,
    relatedRequestLabel: doc.relatedRequestLabel,
    title: doc.title,
    message: doc.message,
    createdAt: doc.createdAt,
  }));
}

export async function getMyFeedback(
  user: AuthenticatedUser
): Promise<FeedbackDocument[]> {
  const db = getDb();
  return db
    .collection<FeedbackDocument>(COLLECTION)
    .find({ userId: user.id })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function getAllFeedbackForAdmin(): Promise<FeedbackDocument[]> {
  const db = getDb();
  return db
    .collection<FeedbackDocument>(COLLECTION)
    .find({})
    .sort({ createdAt: -1 })
    .toArray();
}

export async function createFeedback(
  input: CreateFeedbackInput,
  user: AuthenticatedUser
): Promise<FeedbackDocument> {
  if (user.role === "admin") {
    throw new AppError(
      403,
      "Only donors and volunteers can submit feedback."
    );
  }

  const db = getDb();
  let relatedRequestId: string | undefined;
  let relatedRequestLabel = "General";

  if (input.relatedRequestId && input.relatedRequestId !== "general") {
    if (!ObjectId.isValid(input.relatedRequestId)) {
      throw new AppError(400, "Invalid related blood request ID.");
    }
    const reqDoc = await db
      .collection<DonationRequestDocument>("donation_requests")
      .findOne({ _id: new ObjectId(input.relatedRequestId) });

    if (!reqDoc) {
      throw new AppError(404, "Selected blood request not found.");
    }

    if (reqDoc.status !== "done" && reqDoc.status !== "canceled") {
      throw new AppError(
        400,
        "Feedback can only be linked to completed (done) or canceled requests."
      );
    }

    relatedRequestId = String(reqDoc._id);
    relatedRequestLabel = `${reqDoc.recipientName} (${reqDoc.bloodGroup})`;
  }

  const doc: FeedbackDocument = {
    rating: input.rating,
    relatedRequestId,
    relatedRequestLabel,
    title: input.title,
    message: input.message,
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    userRole: user.role === "volunteer" ? "volunteer" : "donor",
    createdAt: new Date(),
  };

  const result = await db
    .collection<FeedbackDocument>(COLLECTION)
    .insertOne(doc);

  return {
    ...doc,
    _id: result.insertedId,
  };
}

export async function deleteFeedback(
  id: string,
  user: AuthenticatedUser
): Promise<{ deleted: boolean }> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid feedback ID.");
  }

  const db = getDb();
  const collection = db.collection<FeedbackDocument>(COLLECTION);
  const existing = await collection.findOne({ _id: new ObjectId(id) });

  if (!existing) {
    throw new AppError(404, "Feedback not found.");
  }

  if (user.role !== "admin" && existing.userId !== user.id) {
    throw new AppError(403, "You do not have permission to remove this feedback.");
  }

  await collection.deleteOne({ _id: new ObjectId(id) });
  return { deleted: true };
}
