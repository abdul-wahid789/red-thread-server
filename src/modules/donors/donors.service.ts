import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
  type DonationRequestDocument,
} from "../donation-requests/donation-requests.types.ts";

export interface PublicDonorCard {
  id: string;
  name: string;
  image: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  phone: string;
}

export interface DonorHistoryItem {
  id: string;
  recipientName: string;
  hospitalName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  bloodGroup: string;
  donationDate: string;
  donationTime: string;
  status: string;
}

export interface DonorProfileDetails {
  id: string;
  name: string;
  email: string;
  image: string;
  phone: string;
  bloodGroup: string;
  district: string;
  upazila: string;
  role: string;
  status: string;
  memberSince: string | null;
  stats: {
    totalDonations: number;
    inProgressCount: number;
    lastDonatedDate: string | null;
    daysSinceLastDonation: number | null;
    cooldownDays: number;
    isEligible: boolean;
    daysUntilEligible: number;
  };
  history: DonorHistoryItem[];
}

interface DbUserDoc {
  _id?: ObjectId | string;
  id?: string;
  name?: string;
  email?: string;
  image?: string | null;
  bloodGroup?: string | null;
  district?: string | null;
  upazila?: string | null;
  phone?: string | null;
  role?: string | null;
  status?: string | null;
  createdAt?: Date | string | null;
}

export async function searchPublicDonors(params: {
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  all?: boolean;
}): Promise<PublicDonorCard[]> {
  if (
    params.bloodGroup &&
    !BLOOD_GROUPS.includes(params.bloodGroup as BloodGroup)
  ) {
    throw new AppError(400, "Invalid blood group.");
  }

  const db = getDb();
  const users = db.collection<DbUserDoc>("user");

  const filter: Record<string, unknown> = {
    status: { $ne: "blocked" },
  };

  if (params.bloodGroup) filter.bloodGroup = params.bloodGroup;
  if (params.district) filter.district = params.district;
  if (params.upazila) filter.upazila = params.upazila;

  const cursor = users
    .find(filter, {
      projection: {
        id: 1,
        name: 1,
        image: 1,
        bloodGroup: 1,
        district: 1,
        upazila: 1,
        phone: 1,
      },
    })
    .sort({ name: 1 });

  if (!params.all) {
    cursor.limit(60);
  }

  const docs = await cursor.toArray();

  return docs.map((doc) => ({
    id: doc.id ?? String(doc._id ?? ""),
    name: doc.name ?? "Donor",
    image: doc.image ?? "",
    bloodGroup: doc.bloodGroup ?? "",
    district: doc.district ?? "",
    upazila: doc.upazila ?? "",
    phone: doc.phone ?? "",
  }));
}

export async function getDonorProfileDetails(params: {
  id?: string;
  email?: string;
}): Promise<DonorProfileDetails> {
  const donorId = params.id?.trim();
  const donorEmail = params.email?.trim();

  if (!donorId && !donorEmail) {
    throw new AppError(400, "Donor ID or email is required.");
  }

  const db = getDb();
  const users = db.collection<DbUserDoc>("user");
  const requests = db.collection<DonationRequestDocument>("donation_requests");

  const userFilters: Record<string, unknown>[] = [];
  if (donorId) {
    userFilters.push({ id: donorId });
    if (ObjectId.isValid(donorId)) {
      userFilters.push({ _id: new ObjectId(donorId) });
    }
  }
  if (donorEmail) {
    userFilters.push({ email: donorEmail });
  }

  const userDoc = await users.findOne({ $or: userFilters });

  const resolvedId = userDoc?.id ?? (userDoc?._id ? String(userDoc._id) : donorId ?? "");
  const resolvedEmail = userDoc?.email ?? donorEmail ?? "";

  const historyConditions: Record<string, unknown>[] = [];
  if (resolvedId) {
    historyConditions.push({ donorId: resolvedId });
    historyConditions.push({ "confirmedDonors.donorId": resolvedId });
  }
  if (resolvedEmail) {
    historyConditions.push({ donorEmail: resolvedEmail });
    historyConditions.push({ "confirmedDonors.donorEmail": resolvedEmail });
  }

  const historyDocs =
    historyConditions.length > 0
      ? await requests
          .find({ $or: historyConditions })
          .sort({ donationDate: -1, createdAt: -1 })
          .limit(50)
          .toArray()
      : [];

  if (!userDoc && historyDocs.length === 0) {
    throw new AppError(404, "Donor profile not found.");
  }

  const fallbackDoc = historyDocs[0];
  const doneDonations = historyDocs.filter((d) => d.status === "done");
  const inProgressCount = historyDocs.filter(
    (d) => d.status === "inprogress"
  ).length;

  const COOLDOWN_DAYS = 90;
  let lastDonatedDate: string | null = null;
  let daysSinceLastDonation: number | null = null;

  if (doneDonations.length > 0) {
    const sortedDone = [...doneDonations].sort((a, b) =>
      (b.donationDate || "").localeCompare(a.donationDate || "")
    );
    const latest = sortedDone[0];
    if (latest?.donationDate) {
      lastDonatedDate = latest.donationDate;
      const parsed = new Date(`${latest.donationDate}T00:00:00Z`);
      if (!Number.isNaN(parsed.getTime())) {
        const diffMs = Date.now() - parsed.getTime();
        daysSinceLastDonation = Math.max(
          0,
          Math.floor(diffMs / (1000 * 60 * 60 * 24))
        );
      }
    }
  }

  const isEligible =
    daysSinceLastDonation === null || daysSinceLastDonation >= COOLDOWN_DAYS;
  const daysUntilEligible =
    daysSinceLastDonation === null
      ? 0
      : Math.max(0, COOLDOWN_DAYS - daysSinceLastDonation);

  const memberSince = userDoc?.createdAt
    ? new Date(userDoc.createdAt).toISOString()
    : null;

  return {
    id: resolvedId || resolvedEmail,
    name: userDoc?.name ?? fallbackDoc?.donorName ?? "Donor",
    email: resolvedEmail,
    image: userDoc?.image ?? "",
    phone: userDoc?.phone ?? fallbackDoc?.donorPhone ?? "",
    bloodGroup: userDoc?.bloodGroup ?? fallbackDoc?.bloodGroup ?? "",
    district: userDoc?.district ?? fallbackDoc?.recipientDistrict ?? "",
    upazila: userDoc?.upazila ?? fallbackDoc?.recipientUpazila ?? "",
    role: userDoc?.role ?? "donor",
    status: userDoc?.status ?? "active",
    memberSince,
    stats: {
      totalDonations: doneDonations.length,
      inProgressCount,
      lastDonatedDate,
      daysSinceLastDonation,
      cooldownDays: COOLDOWN_DAYS,
      isEligible,
      daysUntilEligible,
    },
    history: historyDocs.map((doc) => ({
      id: String(doc._id ?? ""),
      recipientName: doc.recipientName,
      hospitalName: doc.hospitalName,
      recipientDistrict: doc.recipientDistrict,
      recipientUpazila: doc.recipientUpazila,
      bloodGroup: doc.bloodGroup,
      donationDate: doc.donationDate,
      donationTime: doc.donationTime,
      status: doc.status,
    })),
  };
}
