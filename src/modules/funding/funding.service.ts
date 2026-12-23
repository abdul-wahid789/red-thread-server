import Stripe from "stripe";
import { getDb } from "../../config/db.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { AuthenticatedUser } from "../../shared/middleware/auth.ts";
import type { FundDocument } from "./funding.types.ts";

const COLLECTION = "funds";
const MIN_AMOUNT_BDT = 50;

function getStripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new AppError(500, "STRIPE_SECRET_KEY is not configured.");
  }
  return new Stripe(key);
}

export async function listFundingRecords(): Promise<{
  items: FundDocument[];
  totalFundingBdt: number;
}> {
  const db = getDb();
  const collection = db.collection<FundDocument>(COLLECTION);
  const items = await collection.find({}).sort({ createdAt: -1 }).toArray();
  const totalFundingBdt = items.reduce((sum, item) => sum + item.amount, 0);

  return { items, totalFundingBdt };
}

export async function createFundingCheckout(
  amountBdt: number,
  user: AuthenticatedUser
): Promise<{ url: string }> {
  if (!Number.isFinite(amountBdt) || amountBdt < MIN_AMOUNT_BDT) {
    throw new AppError(
      400,
      `Minimum contribution amount is ${MIN_AMOUNT_BDT} BDT.`
    );
  }

  const stripe = getStripeClient();
  const clientUrl = (
    process.env.CLIENT_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: user.email || undefined,
    line_items: [
      {
        price_data: {
          currency: "bdt",
          product_data: {
            name: "RedThread Blood Donation Support Fund",
            description: "Supporting emergency blood dispatch across Bangladesh",
          },
          unit_amount: Math.round(amountBdt * 100),
        },
        quantity: 1,
      },
    ],
    metadata: {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      amountBdt: String(amountBdt),
    },
    success_url: `${clientUrl}/funding/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl}/funding/cancel`,
  });

  if (!session.url) {
    throw new AppError(502, "Could not create Stripe checkout session.");
  }

  return { url: session.url };
}

export async function verifyFundingSession(
  sessionId: string,
  user: AuthenticatedUser
): Promise<FundDocument> {
  if (!sessionId) {
    throw new AppError(400, "Stripe session_id is required.");
  }

  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status !== "paid") {
    throw new AppError(400, "Payment is not completed.");
  }

  const amountBdt =
    typeof session.amount_total === "number"
      ? session.amount_total / 100
      : Number(session.metadata?.amountBdt ?? 0);

  const db = getDb();
  const collection = db.collection<FundDocument>(COLLECTION);

  const existing = await collection.findOne({ sessionId: session.id });
  if (existing) {
    return existing;
  }

  const doc: FundDocument = {
    sessionId: session.id,
    userId: session.metadata?.userId ?? user.id,
    userName: session.metadata?.userName ?? user.name,
    userEmail: session.metadata?.userEmail ?? user.email,
    amount: amountBdt,
    currency: "BDT",
    status: "paid",
    createdAt: new Date(),
  };

  const result = await collection.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}
