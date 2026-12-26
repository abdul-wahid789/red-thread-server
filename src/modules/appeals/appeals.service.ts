import { ObjectId } from "mongodb";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import { sendContactEmail } from "../contact/contact.service.ts";
import { updateUserStatusByAdmin } from "../users/users.service.ts";
import type {
  AppealStatus,
  PaginatedAppeals,
  UnblockAppeal,
} from "./appeals.types.ts";

interface DbAppealDoc {
  _id?: ObjectId;
  userId: string;
  userName: string;
  userEmail: string;
  userBloodGroup: string;
  userDistrict: string;
  reason: string;
  explanation: string;
  status: AppealStatus;
  adminNote?: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface DbUserLookup {
  bloodGroup?: string | null;
  district?: string | null;
}

function toAppeal(doc: DbAppealDoc): UnblockAppeal {
  return {
    id: String(doc._id ?? ""),
    userId: doc.userId,
    userName: doc.userName,
    userEmail: doc.userEmail,
    userBloodGroup: doc.userBloodGroup ?? "",
    userDistrict: doc.userDistrict ?? "",
    reason: doc.reason,
    explanation: doc.explanation,
    status: doc.status,
    adminNote: doc.adminNote ?? "",
    reviewedByName: doc.reviewedByName ?? "",
    reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function submitUnblockAppeal(
  user: AuthenticatedUser,
  input: { reason: string; explanation: string }
): Promise<UnblockAppeal> {
  if (user.status !== "blocked") {
    throw new AppError(403, "Only blocked accounts can submit an unblock appeal.");
  }

  const reason = input.reason.trim();
  const explanation = input.explanation.trim();

  if (reason.length < 3 || reason.length > 160) {
    throw new AppError(400, "Appeal reason must be between 3 and 160 characters.");
  }
  if (explanation.length < 10 || explanation.length > 1000) {
    throw new AppError(
      400,
      "Explanation must be between 10 and 1000 characters."
    );
  }

  const db = getDb();
  const appeals = db.collection<DbAppealDoc>("unblock_appeals");

  const existingPending = await appeals.findOne({
    $or: [{ userId: user.id }, { userEmail: user.email }],
    status: "pending",
  });

  if (existingPending) {
    throw new AppError(
      409,
      "You already have a pending unblock appeal under review."
    );
  }

  const users = db.collection<DbUserLookup>("user");
  const userFilters: Record<string, unknown>[] = [];
  if (user.id) {
    userFilters.push({ id: user.id });
    if (ObjectId.isValid(user.id)) {
      userFilters.push({ _id: new ObjectId(user.id) });
    }
  }
  if (user.email) {
    userFilters.push({ email: user.email });
  }
  const userDoc =
    userFilters.length > 0 ? await users.findOne({ $or: userFilters }) : null;

  const now = new Date();
  const doc: DbAppealDoc = {
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    userBloodGroup: userDoc?.bloodGroup ?? "",
    userDistrict: userDoc?.district ?? "",
    reason,
    explanation,
    status: "pending",
    adminNote: "",
    reviewedByName: "",
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const inserted = await appeals.insertOne(doc);
  doc._id = inserted.insertedId;

  // Non-blocking email notification to dispatch desk
  void sendContactEmail({
    name: user.name,
    email: user.email,
    subject: `[Unblock Appeal] ${reason} — ${user.name}`,
    message: [
      `Blocked Account: ${user.name} (${user.email})`,
      `Blood Group: ${doc.userBloodGroup || "N/A"}`,
      `District: ${doc.userDistrict || "N/A"}`,
      `Appeal Reason: ${reason}`,
      "",
      "Explanation & Verification Info:",
      explanation,
    ].join("\n"),
  }).catch(() => undefined);

  return toAppeal(doc);
}

export async function getMyLatestAppeal(
  user: AuthenticatedUser
): Promise<UnblockAppeal | null> {
  const db = getDb();
  const appeals = db.collection<DbAppealDoc>("unblock_appeals");

  const doc = await appeals.findOne(
    { $or: [{ userId: user.id }, { userEmail: user.email }] },
    { sort: { createdAt: -1 } }
  );

  return doc ? toAppeal(doc) : null;
}

export async function listUnblockAppeals(options: {
  status?: AppealStatus;
  q?: string;
  page: number;
  limit: number;
}): Promise<PaginatedAppeals> {
  const db = getDb();
  const appeals = db.collection<DbAppealDoc>("unblock_appeals");

  const conditions: Record<string, unknown>[] = [];
  if (options.status) {
    conditions.push({ status: options.status });
  }
  if (options.q?.trim()) {
    const pattern = escapeRegex(options.q.trim());
    conditions.push({
      $or: [
        { userName: { $regex: pattern, $options: "i" } },
        { userEmail: { $regex: pattern, $options: "i" } },
        { reason: { $regex: pattern, $options: "i" } },
      ],
    });
  }

  const filter: Record<string, unknown> =
    conditions.length > 0 ? { $and: conditions } : {};

  const skip = (options.page - 1) * options.limit;

  const [docs, total, allCount, pendingCount, approvedCount, rejectedCount] =
    await Promise.all([
      appeals
        .find(filter)
        .sort({ status: 1, createdAt: -1 })
        .skip(skip)
        .limit(options.limit)
        .toArray(),
      appeals.countDocuments(filter),
      appeals.countDocuments({}),
      appeals.countDocuments({ status: "pending" }),
      appeals.countDocuments({ status: "approved" }),
      appeals.countDocuments({ status: "rejected" }),
    ]);

  return {
    items: docs.map(toAppeal),
    total,
    page: options.page,
    limit: options.limit,
    totalPages: Math.max(1, Math.ceil(total / options.limit)),
    counts: {
      all: allCount,
      pending: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount,
    },
  };
}

export async function reviewUnblockAppeal(
  appealId: string,
  decision: "approve" | "reject",
  adminNote: string | undefined,
  actor: AuthenticatedUser
): Promise<UnblockAppeal> {
  if (!ObjectId.isValid(appealId)) {
    throw new AppError(400, "Invalid appeal ID.");
  }

  const db = getDb();
  const appeals = db.collection<DbAppealDoc>("unblock_appeals");
  const appeal = await appeals.findOne({ _id: new ObjectId(appealId) });

  if (!appeal) {
    throw new AppError(404, "Unblock appeal not found.");
  }
  if (appeal.status !== "pending") {
    throw new AppError(400, "This appeal has already been reviewed.");
  }

  if (decision === "approve") {
    await updateUserStatusByAdmin(appeal.userId, "active", actor);
  }

  const nextStatus: AppealStatus =
    decision === "approve" ? "approved" : "rejected";
  const now = new Date();

  const updated = await appeals.findOneAndUpdate(
    { _id: new ObjectId(appealId) },
    {
      $set: {
        status: nextStatus,
        adminNote: adminNote?.trim() ?? "",
        reviewedById: actor.id,
        reviewedByName: actor.name,
        reviewedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "Unblock appeal not found.");
  }

  return toAppeal(updated);
}
