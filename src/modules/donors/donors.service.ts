import type { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  BLOOD_GROUPS,
  type BloodGroup,
} from "../donation-requests/donation-requests.types.ts";

export interface PublicDonorCard {
  id: string;
  name: string;
  image: string;
  bloodGroup: string;
  district: string;
  upazila: string;
}

interface DbUserDoc {
  _id?: ObjectId | string;
  id?: string;
  name?: string;
  image?: string | null;
  bloodGroup?: string | null;
  district?: string | null;
  upazila?: string | null;
  status?: string | null;
}

export async function searchPublicDonors(params: {
  bloodGroup?: string;
  district?: string;
  upazila?: string;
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

  const docs = await users
    .find(filter, {
      projection: {
        id: 1,
        name: 1,
        image: 1,
        bloodGroup: 1,
        district: 1,
        upazila: 1,
      },
    })
    .sort({ name: 1 })
    .limit(60)
    .toArray();

  return docs.map((doc) => ({
    id: doc.id ?? String(doc._id ?? ""),
    name: doc.name ?? "Donor",
    image: doc.image ?? "",
    bloodGroup: doc.bloodGroup ?? "",
    district: doc.district ?? "",
    upazila: doc.upazila ?? "",
  }));
}
