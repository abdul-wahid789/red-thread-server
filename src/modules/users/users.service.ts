import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type { BloodGroup } from "../donation-requests/donation-requests.types.ts";
import type { UpdateUserProfileInput, UserProfile } from "./users.types.ts";

interface DbUserDoc {
  _id?: ObjectId | string;
  id?: string;
  name?: string;
  email?: string;
  image?: string | null;
  bloodGroup?: string | null;
  district?: string | null;
  upazila?: string | null;
  role?: string | null;
  status?: string | null;
}

function buildUserFilter(user: AuthenticatedUser) {
  const filters: Record<string, unknown>[] = [];
  if (user.id) {
    filters.push({ id: user.id });
    if (ObjectId.isValid(user.id)) {
      filters.push({ _id: new ObjectId(user.id) });
    }
  }
  if (user.email) {
    filters.push({ email: user.email });
  }
  return { $or: filters };
}

function toProfile(doc: DbUserDoc | null, fallback: AuthenticatedUser): UserProfile {
  return {
    id: doc?.id ?? String(doc?._id ?? fallback.id),
    name: doc?.name ?? fallback.name,
    email: doc?.email ?? fallback.email,
    image: doc?.image ?? "",
    bloodGroup: (doc?.bloodGroup as BloodGroup | null) ?? "",
    district: doc?.district ?? "",
    upazila: doc?.upazila ?? "",
    role: doc?.role ?? fallback.role,
    status: doc?.status ?? fallback.status,
  };
}

export async function getMyProfile(
  user: AuthenticatedUser
): Promise<UserProfile> {
  const db = getDb();
  const users = db.collection<DbUserDoc>("user");
  const doc = await users.findOne(buildUserFilter(user));
  return toProfile(doc, user);
}

export async function updateMyProfile(
  user: AuthenticatedUser,
  input: UpdateUserProfileInput
): Promise<UserProfile> {
  const db = getDb();
  const users = db.collection<DbUserDoc>("user");

  const updateFields: Record<string, unknown> = {
    name: input.name,
    bloodGroup: input.bloodGroup,
    district: input.district,
    upazila: input.upazila,
    updatedAt: new Date(),
  };

  if (input.image !== undefined) {
    updateFields.image = input.image;
  }

  const updated = await users.findOneAndUpdate(
    buildUserFilter(user),
    { $set: updateFields },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User profile not found.");
  }

  return toProfile(updated, user);
}
