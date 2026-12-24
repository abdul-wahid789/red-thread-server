import { AppError } from "../../shared/errors/AppError.ts";
import {
  buildContactEmailHtml,
  buildContactEmailText,
} from "./contact.template.ts";
import type {
  SendContactMessageInput,
  SendContactMessageResult,
} from "./contact.types.ts";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM_EMAIL = "RedThread Dispatch <onboarding@resend.dev>";
const CONTACT_RECIPIENT_EMAIL =process.env.RESEND_EMAIL ;

export async function sendContactEmail(
  input: SendContactMessageInput
): Promise<SendContactMessageResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!apiKey) {
    throw new AppError(
      500,
      "Email service is not configured on the server (missing RESEND_API_KEY)."
    );
  }

  const receivedAt = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date());

  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: DEFAULT_FROM_EMAIL,
      to: [CONTACT_RECIPIENT_EMAIL],
      reply_to: input.email,
      subject: `[RedThread Contact] ${input.subject}`,
      html: buildContactEmailHtml(input, `${receivedAt} (BST)`),
      text: buildContactEmailText(input, `${receivedAt} (BST)`),
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    id?: string;
    message?: string;
    error?: { message?: string };
  } | null;

  if (!response.ok || !payload?.id) {
    const reason =
      payload?.message ??
      payload?.error?.message ??
      `Resend API error (${response.status})`;
    throw new AppError(502, `Failed to send email: ${reason}`);
  }

  return { id: payload.id };
}
