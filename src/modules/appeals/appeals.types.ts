export type AppealStatus = "pending" | "approved" | "rejected";

export interface UnblockAppeal {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userBloodGroup: string;
  userDistrict: string;
  reason: string;
  explanation: string;
  status: AppealStatus;
  adminNote: string;
  reviewedByName: string;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAppeals {
  items: UnblockAppeal[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
  };
}
