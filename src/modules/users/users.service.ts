import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type { BloodGroup } from "../donation-requests/donation-requests.types.ts";
import type {
  AdminUpdateUserInput,
  UpdateUserProfileInput,
  UserProfile,
} from "./users.types.ts";

interface DbUserDoc {
  _id?: ObjectId | string;
  id?: string;
  name?: string;
  email?: string;
  image?: string | null;
  phone?: string | null;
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
    phone: doc?.phone ?? "",
    bloodGroup: (doc?.bloodGroup as BloodGroup | null) ?? "",
    district: doc?.district ?? "",
    upazila: doc?.upazila ?? "",
    role: doc?.role ?? fallback.role,
    status: doc?.status ?? fallback.status,
  };
}

export interface PaginatedUsers {
  items: UserProfile[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: {
    all: number;
    active: number;
    blocked: number;
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listAllUsers(options: {
  status?: "active" | "blocked";
  q?: string;
  page: number;
  limit: number;
}): Promise<PaginatedUsers> {
  const db = getDb();
  const users = db.collection<DbUserDoc>("user");

  const conditions: Record<string, unknown>[] = [];
  if (options.status === "blocked") {
    conditions.push({ status: "blocked" });
  } else if (options.status === "active") {
    conditions.push({
      $or: [{ status: "active" }, { status: { $exists: false } }],
    });
  }

  if (options.q?.trim()) {
    const pattern = escapeRegex(options.q.trim());
    conditions.push({
      $or: [
        { name: { $regex: pattern, $options: "i" } },
        { email: { $regex: pattern, $options: "i" } },
      ],
    });
  }

  const filter: Record<string, unknown> =
    conditions.length > 1
      ? { $and: conditions }
      : conditions.length === 1
        ? conditions[0]
        : {};

  const skip = (options.page - 1) * options.limit;

  const [docs, total, allCount, blockedCount] = await Promise.all([
    users.find(filter).sort({ createdAt: -1 }).skip(skip).limit(options.limit).toArray(),
    users.countDocuments(filter),
    users.countDocuments({}),
    users.countDocuments({ status: "blocked" }),
  ]);

  const items: UserProfile[] = docs.map((doc) => ({
    id: doc.id ?? String(doc._id ?? ""),
    name: doc.name ?? "User",
    email: doc.email ?? "",
    image: doc.image ?? "",
    phone: doc.phone ?? "",
    bloodGroup: (doc.bloodGroup as BloodGroup | null) ?? "",
    district: doc.district ?? "",
    upazila: doc.upazila ?? "",
    role: doc.role ?? "donor",
    status: doc.status ?? "active",
  }));

  return {
    items,
    total,
    page: options.page,
    limit: options.limit,
    totalPages: Math.max(1, Math.ceil(total / options.limit)),
    counts: {
      all: allCount,
      active: Math.max(0, allCount - blockedCount),
      blocked: blockedCount,
    },
  };
}

function buildTargetUserFilter(targetId: string) {
  const filters: Record<string, unknown>[] = [{ id: targetId }];
  if (ObjectId.isValid(targetId)) {
    filters.push({ _id: new ObjectId(targetId) });
  }
  return { $or: filters };
}

export async function updateUserStatusByAdmin(
  targetId: string,
  nextStatus: "active" | "blocked",
  actor: AuthenticatedUser
): Promise<UserProfile> {
  if (targetId === actor.id && nextStatus === "blocked") {
    throw new AppError(400, "You cannot block your own admin account.");
  }

  const db = getDb();
  const users = db.collection<DbUserDoc>("user");
  const updated = await users.findOneAndUpdate(
    buildTargetUserFilter(targetId),
    { $set: { status: nextStatus, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found.");
  }

  return toProfile(updated, actor);
}

export async function updateUserRoleByAdmin(
  targetId: string,
  nextRole: "donor" | "volunteer" | "admin",
  actor: AuthenticatedUser
): Promise<UserProfile> {
  const db = getDb();
  const users = db.collection<DbUserDoc>("user");
  const updated = await users.findOneAndUpdate(
    buildTargetUserFilter(targetId),
    { $set: { role: nextRole, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found.");
  }

  return toProfile(updated, actor);
}

export async function updateUserByAdmin(
  targetId: string,
  input: AdminUpdateUserInput,
  actor: AuthenticatedUser
): Promise<UserProfile> {
  const db = getDb();
  const users = db.collection<DbUserDoc>("user");

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) updates.name = input.name;
  if (input.bloodGroup !== undefined) updates.bloodGroup = input.bloodGroup;
  if (input.district !== undefined) updates.district = input.district;
  if (input.upazila !== undefined) updates.upazila = input.upazila;
  if (input.role !== undefined) updates.role = input.role;
  if (input.status !== undefined) updates.status = input.status;

  const updated = await users.findOneAndUpdate(
    buildTargetUserFilter(targetId),
    { $set: updates },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found.");
  }

  return toProfile(updated, actor);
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
  if (input.phone !== undefined) {
    updateFields.phone = input.phone;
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
