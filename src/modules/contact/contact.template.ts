import type { SendContactMessageInput } from "./contact.types.ts";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildContactEmailHtml(
  input: SendContactMessageInput,
  receivedAt: string
): string {
  const safeName = escapeHtml(input.name);
  const safeEmail = escapeHtml(input.email);
  const safeSubject = escapeHtml(input.subject);
  const safeMessage = escapeHtml(input.message).replace(/\n/g, "<br />");
  const safeTime = escapeHtml(receivedAt);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeSubject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="height:4px;background-color:#dc2626;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:24px 28px 18px 28px;border-bottom:1px solid #e2e8f0;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td>
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#fef2f2;color:#b91c1c;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">
                        RedThread · Dispatch Contact
                      </span>
                    </td>
                    <td align="right" style="font-size:12px;color:#64748b;">
                      ${safeTime}
                    </td>
                  </tr>
                </table>
                <h1 style="margin:14px 0 4px 0;font-size:20px;line-height:1.3;font-weight:700;color:#0f172a;">
                  ${safeSubject}
                </h1>
                <p style="margin:0;font-size:13px;color:#475569;">
                  New inbound message submitted from the RedThread home page contact desk.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:20px;">
                  <tr>
                    <td style="padding:14px 16px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                          <td style="padding:4px 0;width:90px;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">
                            Sender
                          </td>
                          <td style="padding:4px 0;font-size:14px;font-weight:600;color:#0f172a;">
                            ${safeName}
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:4px 0;width:90px;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">
                            Reply To
                          </td>
                          <td style="padding:4px 0;font-size:14px;">
                            <a href="mailto:${safeEmail}" style="color:#dc2626;text-decoration:none;font-weight:500;">
                              ${safeEmail}
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">
                  Message
                </p>
                <div style="padding:16px;border-radius:8px;border:1px solid #e2e8f0;background-color:#ffffff;font-size:14px;line-height:1.65;color:#1e293b;">
                  ${safeMessage}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                Hit <strong>Reply</strong> in your email client to respond directly to ${safeName} (${safeEmail}).
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildContactEmailText(
  input: SendContactMessageInput,
  receivedAt: string
): string {
  return [
    "REDTHREAD DISPATCH CONTACT",
    `Received: ${receivedAt}`,
    `Subject: ${input.subject}`,
    `From: ${input.name} <${input.email}>`,
    "",
    "Message:",
    input.message,
  ].join("\n");
}
