import type { ObjectId } from "mongodb";

export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];
export type DonationStatus = "pending" | "inprogress" | "done" | "canceled";

export interface ConfirmedDonor {
  donorId: string;
  donorName: string;
  donorEmail: string;
  donorPhone?: string;
  confirmedAt: Date;
}

export interface CreateDonationRequestInput {
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
}

export interface DonationRequestDocument extends CreateDonationRequestInput {
  _id?: ObjectId;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  donorId?: string;
  donorName?: string;
  donorEmail?: string;
  donorPhone?: string;
  confirmedUnits?: number;
  confirmedDonors?: ConfirmedDonor[];
  status: DonationStatus;
  createdAt: Date;
  updatedAt: Date;
}
