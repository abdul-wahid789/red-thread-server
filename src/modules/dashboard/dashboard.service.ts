import { getDb } from "../../config/db.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type { DonationRequestDocument } from "../donation-requests/donation-requests.types.ts";

interface MonthlyPoint {
  month: string;
  completed: number;
  pending: number;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function buildLast6MonthsActivity(
  docs: DonationRequestDocument[]
): MonthlyPoint[] {
  const now = new Date();
  const buckets = new Map<string, MonthlyPoint>();

  for (let i = 5; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    buckets.set(key, {
      month: MONTH_NAMES[date.getMonth()],
      completed: 0,
      pending: 0,
    });
  }

  for (const doc of docs) {
    const created = new Date(doc.createdAt);
    const key = `${created.getFullYear()}-${created.getMonth()}`;
    const bucket = buckets.get(key);
    if (!bucket) continue;

    if (doc.status === "done") {
      bucket.completed += 1;
    } else if (doc.status === "pending" || doc.status === "inprogress") {
      bucket.pending += 1;
    }
  }

  return Array.from(buckets.values());
}

export async function getDashboardOverview(user: AuthenticatedUser) {
  const db = getDb();
  const requests = db.collection<DonationRequestDocument>("donation_requests");

  if (user.role === "admin" || user.role === "volunteer") {
    const users = db.collection("user");
    const funds = db.collection<{ amount?: number }>("funds");

    const [totalUsers, allRequests, fundRecords] = await Promise.all([
      users.countDocuments(),
      requests.find({}).sort({ createdAt: -1 }).toArray(),
      funds.find({}, { projection: { amount: 1 } }).toArray(),
    ]);

    const totalFundingBdt = fundRecords.reduce(
      (sum, item) => sum + (typeof item.amount === "number" ? item.amount : 0),
      0
    );

    return {
      role: user.role,
      stats: {
        totalUsers,
        totalFundingBdt,
        totalRequests: allRequests.length,
        pendingRequests: allRequests.filter((r) => r.status === "pending")
          .length,
        inProgressRequests: allRequests.filter((r) => r.status === "inprogress")
          .length,
        completedRequests: allRequests.filter((r) => r.status === "done").length,
      },
      activity: buildLast6MonthsActivity(allRequests),
      recentRequests: allRequests.slice(0, 5),
    };
  }

  const myRequests = await requests
    .find({ requesterId: user.id })
    .sort({ createdAt: -1 })
    .toArray();

  const donationsCompleted = await requests.countDocuments({
    donorEmail: user.email,
    status: "done",
  });

  return {
    role: "donor" as const,
    stats: {
      totalRequests: myRequests.length,
      pendingRequests: myRequests.filter((r) => r.status === "pending").length,
      inProgressRequests: myRequests.filter((r) => r.status === "inprogress")
        .length,
      completedRequests: myRequests.filter((r) => r.status === "done").length,
      recoveryDaysRemaining: 0,
      donationsCompleted,
    },
    activity: buildLast6MonthsActivity(myRequests),
    recentRequests: myRequests.slice(0, 3),
  };
}
