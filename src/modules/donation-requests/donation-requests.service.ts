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
const COOLDOWN_DAYS = 90;
const COOLDOWN_MS = COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export interface DonorCooldownStatus {
  inCooldown: boolean;
  remainingDays: number;
  lastDonatedAt: Date | null;
  eligibleAt: Date | null;
}

export async function getDonorCooldownStatus(donor: {
  id: string;
  email: string;
}): Promise<DonorCooldownStatus> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);

  const lastCompleted = await collection.findOne(
    {
      status: "done",
      $or: [
        { donorId: donor.id },
        { donorEmail: donor.email },
        { "confirmedDonors.donorId": donor.id },
        { "confirmedDonors.donorEmail": donor.email },
      ],
    },
    {
      sort: { updatedAt: -1, createdAt: -1 },
      projection: { updatedAt: 1, createdAt: 1 },
    }
  );

  if (!lastCompleted) {
    return {
      inCooldown: false,
      remainingDays: 0,
      lastDonatedAt: null,
      eligibleAt: null,
    };
  }

  const lastDonatedAt = lastCompleted.updatedAt ?? lastCompleted.createdAt;
  const elapsedMs = Date.now() - new Date(lastDonatedAt).getTime();

  if (elapsedMs >= COOLDOWN_MS) {
    return {
      inCooldown: false,
      remainingDays: 0,
      lastDonatedAt,
      eligibleAt: null,
    };
  }

  const remainingMs = COOLDOWN_MS - elapsedMs;
  const remainingDays = Math.max(
    1,
    Math.ceil(remainingMs / (24 * 60 * 60 * 1000))
  );
  const eligibleAt = new Date(new Date(lastDonatedAt).getTime() + COOLDOWN_MS);

  return {
    inCooldown: true,
    remainingDays,
    lastDonatedAt,
    eligibleAt,
  };
}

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

  const openCondition: Filter<DonationRequestDocument> = {
    $or: [
      { status: "pending" },
      {
        status: "inprogress",
        $expr: {
          $lt: [
            { $ifNull: ["$confirmedUnits", 0] },
            { $ifNull: ["$unitsNeeded", 1] },
          ],
        },
      },
    ],
  };

  const filter: Filter<DonationRequestDocument> = options.bloodGroup
    ? {
        $and: [
          openCondition,
          {
            bloodGroup: options.bloodGroup as DonationRequestDocument["bloodGroup"],
          },
        ],
      }
    : openCondition;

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
    collection.distinct("recipientDistrict", openCondition),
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

export interface StaffDonorRecordInput {
  donorName?: string;
  donorEmail?: string;
  donorPhone?: string;
}

export async function updateDonationRequestStatus(
  id: string,
  nextStatus: "inprogress" | "done" | "canceled",
  user: AuthenticatedUser,
  donorInfo?: StaffDonorRecordInput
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

  const setFields: Partial<DonationRequestDocument> & {
    status: DonationStatus;
    updatedAt: Date;
  } = {
    status: nextStatus,
    updatedAt: new Date(),
  };

  let pushDonorEntry:
    | {
        donorId: string;
        donorName: string;
        donorEmail: string;
        donorPhone?: string;
        confirmedAt: Date;
      }
    | undefined;

  if (nextStatus === "done" && donorInfo?.donorName?.trim()) {
    const cleanName = donorInfo.donorName.trim();
    const cleanEmail = donorInfo.donorEmail?.trim() ?? "";
    const cleanPhone = donorInfo.donorPhone?.trim() ?? "";

    setFields.donorName = cleanName;
    if (cleanEmail) setFields.donorEmail = cleanEmail;
    if (cleanPhone) setFields.donorPhone = cleanPhone;
    setFields.confirmedUnits = Math.max(
      existing.confirmedUnits ?? 0,
      existing.unitsNeeded ?? 1
    );

    if (!existing.donorName) {
      pushDonorEntry = {
        donorId: `staff-${user.id}-${Date.now()}`,
        donorName: cleanName,
        donorEmail: cleanEmail || "Walk-in / Recorded by staff",
        ...(cleanPhone ? { donorPhone: cleanPhone } : {}),
        confirmedAt: new Date(),
      };
    }
  }

  const updated = await collection.findOneAndUpdate(
    { _id: new ObjectId(id) },
    pushDonorEntry
      ? {
          $set: setFields,
          $push: { confirmedDonors: pushDonorEntry },
        }
      : { $set: setFields },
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

  const cooldown = await getDonorCooldownStatus({
    id: donor.id,
    email: donor.email,
  });
  if (cooldown.inCooldown && cooldown.eligibleAt) {
    const eligibleLabel = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(cooldown.eligibleAt);
    throw new AppError(
      409,
      `90-day recovery cooldown active: ${cooldown.remainingDays} day${
        cooldown.remainingDays === 1 ? "" : "s"
      } remaining. You can donate again on ${eligibleLabel}.`
    );
  }

  const nextConfirmedUnits = (existing.confirmedUnits ?? 0) + 1;
  const nextStatus: DonationStatus = "inprogress";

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
