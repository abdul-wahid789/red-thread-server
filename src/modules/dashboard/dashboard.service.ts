import { getDb } from "../../config/db.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type { DonationRequestDocument } from "../donation-requests/donation-requests.types.ts";
import { getDonorCooldownStatus } from "../donation-requests/donation-requests.service.ts";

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

    const [totalUsers, blockedUsers, allRequests, fundRecords] =
      await Promise.all([
        users.countDocuments(),
        users.countDocuments({ status: "blocked" }),
        requests.find({}).sort({ createdAt: -1 }).toArray(),
        funds.find({}, { projection: { amount: 1 } }).toArray(),
      ]);

    const totalFundingBdt = fundRecords.reduce(
      (sum, item) => sum + (typeof item.amount === "number" ? item.amount : 0),
      0
    );

    const groupCounts = new Map<string, { open: number; total: number }>();
    for (const r of allRequests) {
      const entry = groupCounts.get(r.bloodGroup) ?? { open: 0, total: 0 };
      entry.total += 1;
      if (r.status === "pending" || r.status === "inprogress") {
        entry.open += 1;
      }
      groupCounts.set(r.bloodGroup, entry);
    }

    const bloodGroupDemand = Array.from(groupCounts.entries())
      .map(([group, counts]) => ({
        group,
        open: counts.open,
        total: counts.total,
        fulfillmentPct:
          counts.total === 0
            ? 100
            : Math.round(((counts.total - counts.open) / counts.total) * 100),
      }))
      .sort((a, b) => b.open - a.open)
      .slice(0, 4);

    return {
      role: user.role,
      stats: {
        totalUsers,
        blockedUsers,
        totalFundingBdt,
        totalRequests: allRequests.length,
        pendingRequests: allRequests.filter((r) => r.status === "pending")
          .length,
        inProgressRequests: allRequests.filter((r) => r.status === "inprogress")
          .length,
        completedRequests: allRequests.filter((r) => r.status === "done").length,
      },
      bloodGroupDemand,
      activity: buildLast6MonthsActivity(allRequests),
      recentRequests: allRequests.slice(0, 5),
    };
  }

  const myRequests = await requests
    .find({ requesterId: user.id })
    .sort({ createdAt: -1 })
    .toArray();

  const [donationsCompleted, cooldown] = await Promise.all([
    requests.countDocuments({
      status: "done",
      $or: [
        { donorId: user.id },
        { donorEmail: user.email },
        { "confirmedDonors.donorId": user.id },
      ],
    }),
    getDonorCooldownStatus({ id: user.id, email: user.email }),
  ]);

  return {
    role: "donor" as const,
    stats: {
      totalRequests: myRequests.length,
      pendingRequests: myRequests.filter((r) => r.status === "pending").length,
      inProgressRequests: myRequests.filter((r) => r.status === "inprogress")
        .length,
      completedRequests: myRequests.filter((r) => r.status === "done").length,
      recoveryDaysRemaining: cooldown.remainingDays,
      donationsCompleted,
    },
    activity: buildLast6MonthsActivity(myRequests),
    recentRequests: myRequests.slice(0, 3),
  };
}
