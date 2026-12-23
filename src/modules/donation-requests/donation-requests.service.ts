import { ObjectId, type Filter } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type {
  CreateDonationRequestInput,
  DonationRequestDocument,
  DonationStatus,
} from "./donation-requests.types.ts";

const COLLECTION = "donation_requests";

export interface PaginatedDonationRequests {
  items: DonationRequestDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function getMyDonationRequests(
  user: AuthenticatedUser,
  options: { status?: DonationStatus; page: number; limit: number }
): Promise<PaginatedDonationRequests> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);

  const filter: Filter<DonationRequestDocument> = { requesterId: user.id };
  if (options.status) {
    filter.status = options.status;
  }

  const skip = (options.page - 1) * options.limit;

  const [items, total] = await Promise.all([
    collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(options.limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  return {
    items,
    total,
    page: options.page,
    limit: options.limit,
    totalPages: Math.max(1, Math.ceil(total / options.limit)),
  };
}

export interface PublicPendingRequestsResult {
  items: {
    _id: string;
    recipientName: string;
    recipientDistrict: string;
    recipientUpazila: string;
    hospitalName: string;
    bloodGroup: string;
    donationDate: string;
    donationTime: string;
    status: DonationStatus;
  }[];
  total: number;
  activeDistricts: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function getPublicPendingRequests(options: {
  bloodGroup?: string;
  page: number;
  limit: number;
}): Promise<PublicPendingRequestsResult> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);

  const filter: Filter<DonationRequestDocument> = { status: "pending" };
  if (options.bloodGroup) {
    filter.bloodGroup = options.bloodGroup as DonationRequestDocument["bloodGroup"];
  }

  const skip = (options.page - 1) * options.limit;

  const [docs, total, distinctDistricts] = await Promise.all([
    collection
      .find(filter, {
        projection: {
          recipientName: 1,
          recipientDistrict: 1,
          recipientUpazila: 1,
          hospitalName: 1,
          bloodGroup: 1,
          donationDate: 1,
          donationTime: 1,
          status: 1,
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(options.limit)
      .toArray(),
    collection.countDocuments(filter),
    collection.distinct("recipientDistrict", { status: "pending" }),
  ]);

  return {
    items: docs.map((doc) => ({
      _id: String(doc._id),
      recipientName: doc.recipientName,
      recipientDistrict: doc.recipientDistrict,
      recipientUpazila: doc.recipientUpazila,
      hospitalName: doc.hospitalName,
      bloodGroup: doc.bloodGroup,
      donationDate: doc.donationDate,
      donationTime: doc.donationTime,
      status: doc.status,
    })),
    total,
    activeDistricts: distinctDistricts.length,
    page: options.page,
    limit: options.limit,
    totalPages: Math.max(1, Math.ceil(total / options.limit)),
  };
}

export async function getAllDonationRequests(options: {
  status?: DonationStatus;
  page: number;
  limit: number;
}): Promise<PaginatedDonationRequests> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);

  const filter: Filter<DonationRequestDocument> = {};
  if (options.status) {
    filter.status = options.status;
  }

  const skip = (options.page - 1) * options.limit;

  const [items, total] = await Promise.all([
    collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(options.limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  return {
    items,
    total,
    page: options.page,
    limit: options.limit,
    totalPages: Math.max(1, Math.ceil(total / options.limit)),
  };
}

export async function getDonationRequestById(
  id: string
): Promise<DonationRequestDocument> {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid donation request ID.");
  }

  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);
  const doc = await collection.findOne({ _id: new ObjectId(id) });

  if (!doc) {
    throw new AppError(404, "Donation request not found.");
  }

  return doc;
}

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
  nextStatus: "inprogress" | "done" | "canceled",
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

  if (nextStatus === "inprogress") {
    if (!isStaff) {
      throw new AppError(
        403,
        "Only volunteers or admins can mark a pending request in progress."
      );
    }
    if (existing.status !== "pending") {
      throw new AppError(
        400,
        "Only pending requests can be marked in progress."
      );
    }
  } else if (existing.status !== "inprogress") {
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

export async function updateDonationRequest(
  id: string,
  input: CreateDonationRequestInput,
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

  if (existing.requesterId !== user.id) {
    throw new AppError(
      403,
      "Only the user who created this request can edit it."
    );
  }

  const updated = await collection.findOneAndUpdate(
    { _id: new ObjectId(id) },
    {
      $set: {
        ...input,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "Donation request not found.");
  }

  return updated;
}

export async function donateToRequest(
  id: string,
  donor: AuthenticatedUser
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

  if (existing.requesterId === donor.id) {
    throw new AppError(400, "You cannot pledge to your own donation request.");
  }

  const updated = await collection.findOneAndUpdate(
    { _id: new ObjectId(id), status: "pending" },
    {
      $set: {
        status: "inprogress",
        donorId: donor.id,
        donorName: donor.name,
        donorEmail: donor.email,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(
      409,
      "This donation request is no longer pending."
    );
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
