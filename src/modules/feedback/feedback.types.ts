import type { ObjectId } from "mongodb";

export interface CreateFeedbackInput {
  rating: number;
  relatedRequestId?: string;
  relatedRequestLabel?: string;
  title: string;
  message: string;
}

export interface FeedbackDocument extends CreateFeedbackInput {
  _id?: ObjectId;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: "donor" | "volunteer";
  createdAt: Date;
}

export interface PublicFeedbackItem {
  _id: string;
  userName: string;
  userRole: "donor" | "volunteer";
  rating: number;
  relatedRequestId?: string;
  relatedRequestLabel?: string;
  title: string;
  message: string;
  createdAt: Date;
}
