import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type {
  CreateDonationRequestInput,
  DonationRequestDocument,
} from "./donation-requests.types.ts";

const COLLECTION = "donation_requests";

export async function createDonationRequest(
  input: CreateDonationRequestInput,
  requester: AuthenticatedUser
): Promise<DonationRequestDocument> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);
  const now = new Date();

  const doc: DonationRequestDocument = {
    ...input,
    requesterId: requester.id,
    requesterName: requester.name,
    requesterEmail: requester.email,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection.insertOne(doc);
  return {
    ...doc,
    _id: result.insertedId,
  };
}

export async function updateDonationRequestStatus(
  id: string,
  nextStatus: "done" | "canceled",
  user: AuthenticatedUser
): Promise<DonationRequestDocument> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid donation request ID.");
  }

  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);
  const existing = await collection.findOne({ _id: new ObjectId(id) });

  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  const isOwner = existing.requesterId === user.id;
  const isStaff = user.role === "admin" || user.role === "volunteer";
  if (!isOwner && !isStaff) {
    throw new AppError(403, "You cannot update this donation request.");
  }

  if (existing.status !== "inprogress") {
    throw new AppError(
      400,
      "Only in-progress requests can be marked done or canceled."
    );
  }

  const updated = await collection.findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: { status: nextStatus, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "Donation request not found.");
  }

  return updated;
}

export async function deleteDonationRequest(
  id: string,
  user: AuthenticatedUser
): Promise<{ deleted: boolean }> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid donation request ID.");
  }

  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);
  const existing = await collection.findOne({ _id: new ObjectId(id) });

  if (!existing) {
    throw new AppError(404, "Donation request not found.");
  }

  if (existing.requesterId !== user.id && user.role !== "admin") {
    throw new AppError(403, "You cannot delete this donation request.");
  }

  await collection.deleteOne({ _id: new ObjectId(id) });
  return { deleted: true };
}
