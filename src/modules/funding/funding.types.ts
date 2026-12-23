import type { ObjectId } from "mongodb";

export interface FundDocument {
  _id?: ObjectId;
  sessionId: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  currency: "BDT";
  status: "paid";
  createdAt: Date;
}
