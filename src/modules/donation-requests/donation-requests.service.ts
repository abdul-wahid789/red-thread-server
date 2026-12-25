import { ObjectId, type Filter } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import {
  BLOOD_GROUPS,
  type CreateDonationRequestInput,
  type DonationRequestDocument,
  type DonationStatus,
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

export interface BloodGroupSummaryItem {
  group: string;
  open: number;
  urgent: boolean;
  leastTimeHospital: string | null;
  nearestDate: string | null;
  nearestTime: string | null;
  nearestRequestId: string | null;
}

export interface PublicDemandSummary {
  totalOpenRequests: number;
  groups: BloodGroupSummaryItem[];
}

function parseDhakaTimestamp(dateStr: string, timeStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : "23:59";
  const ms = Date.parse(`${dateStr}T${safeTime}:00+06:00`);
  return Number.isNaN(ms) ? null : ms;
}

export async function getPublicDemandSummary(): Promise<PublicDemandSummary> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);
  const pendingDocs = await collection
    .find({ status: "pending" })
    .toArray();

  const nowMs = Date.now();
  const threeHoursMs = 3 * 60 * 60 * 1000;
  const oneHourMs = 60 * 60 * 1000;

  const groups: BloodGroupSummaryItem[] = BLOOD_GROUPS.map((group) => {
    const matching = pendingDocs.filter((doc) => doc.bloodGroup === group);

    let urgent = false;
    let earliestMs = Infinity;
    let nearestDoc: DonationRequestDocument | null = null;

    for (const doc of matching) {
      const ts = parseDhakaTimestamp(doc.donationDate, doc.donationTime);
      if (ts !== null) {
        const diff = ts - nowMs;
        if (diff <= threeHoursMs && diff >= -oneHourMs) {
          urgent = true;
        }
        if (ts < earliestMs) {
          earliestMs = ts;
          nearestDoc = doc;
        }
      } else if (!nearestDoc) {
        nearestDoc = doc;
      }
    }

    return {
      group,
      open: matching.length,
      urgent,
      leastTimeHospital: nearestDoc?.hospitalName ?? null,
      nearestDate: nearestDoc?.donationDate ?? null,
      nearestTime: nearestDoc?.donationTime ?? null,
      nearestRequestId: nearestDoc?._id ? String(nearestDoc._id) : null,
    };
  });

  return {
    totalOpenRequests: pendingDocs.length,
    groups,
  };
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
    confirmedUnits: 0,
    confirmedDonors: [],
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

  if (existing.requesterId !== user.id && user.role !== "admin") {
    throw new AppError(
      403,
      "Only the requester or an admin can edit this donation request."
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
  donor: AuthenticatedUser,
  donorPhoneInput?: string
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

  if (existing.status === "done" || existing.status === "canceled") {
    throw new AppError(409, "This donation request is already closed.");
  }

  const alreadyConfirmed = (existing.confirmedDonors ?? []).some(
    (entry) => entry.donorId === donor.id
  );
  if (alreadyConfirmed) {
    throw new AppError(
      400,
      "You have already confirmed a donation for this request."
    );
  }

  const targetUnits = existing.unitsNeeded ?? 1;
  const nextConfirmedUnits = (existing.confirmedUnits ?? 0) + 1;
  const nextStatus: DonationStatus =
    nextConfirmedUnits >= targetUnits || existing.status === "inprogress"
      ? "inprogress"
      : "pending";

  let resolvedPhone = donorPhoneInput?.trim() ?? "";
  if (!resolvedPhone) {
    const userDoc = await db
      .collection<{ _id?: ObjectId; id?: string; phone?: string }>("user")
      .findOne(
        ObjectId.isValid(donor.id)
          ? { $or: [{ _id: new ObjectId(donor.id) }, { id: donor.id }] }
          : { id: donor.id },
        { projection: { phone: 1 } }
      );
    resolvedPhone = userDoc?.phone?.trim() ?? "";
  }

  const confirmation = {
    donorId: donor.id,
    donorName: donor.name,
    donorEmail: donor.email,
    ...(resolvedPhone ? { donorPhone: resolvedPhone } : {}),
    confirmedAt: new Date(),
  };

  const updated = await collection.findOneAndUpdate(
    {
      _id: new ObjectId(id),
      status: { $in: ["pending", "inprogress"] },
    },
    {
      $set: {
        status: nextStatus,
        donorId: donor.id,
        donorName: donor.name,
        donorEmail: donor.email,
        ...(resolvedPhone ? { donorPhone: resolvedPhone } : {}),
        confirmedUnits: nextConfirmedUnits,
        updatedAt: new Date(),
      },
      $push: {
        confirmedDonors: confirmation,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(409, "This donation request is no longer open.");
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
