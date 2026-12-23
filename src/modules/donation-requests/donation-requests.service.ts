import { getDb } from "../../config/db.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type {
  CreateDonationRequestInput,
  DonationRequestDocument,
} from "./donation-requests.types.ts";

const COLLECTION = "donation_requests";

export async function createDonationRequest(
  input: CreateDonationRequestInput,
  requester: AuthenticatedUser
): Promise<DonationRequestDocument> {
  const db = getDb();
  const collection = db.collection<DonationRequestDocument>(COLLECTION);
  const now = new Date();

  const doc: DonationRequestDocument = {
    ...input,
    requesterId: requester.id,
    requesterName: requester.name,
    requesterEmail: requester.email,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection.insertOne(doc);
  return {
    ...doc,
    _id: result.insertedId,
  };
}
