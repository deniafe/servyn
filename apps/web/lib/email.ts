import "server-only";
import { createLogger } from "@servyn/observability";

const log = createLogger({ service: "web", module: "email" });

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
}

/**
 * Single Resend client for the entire app.
 * All email sending routes through here — never raw fetch to Resend directly.
 * Returns true on success, false on failure (non-throwing so callers can
 * continue if the email fails).
 */
export async function sendEmail(payload: EmailPayload): Promise<boolean> {
  const apiKey = process.env["RESEND_API_KEY"];
  const from =
    process.env["RESEND_FROM_EMAIL"] ?? "Servyn <notifications@servyn.net>";

  if (!apiKey) {
    log.info("email logged (RESEND_API_KEY not configured)", {
      to: payload.to,
      subject: payload.subject,
    });
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
      }),
    });

    if (!res.ok) {
      log.warn("resend request failed", {
        status: res.status,
        subject: payload.subject,
      });
      return false;
    }

    log.info("email sent", { to: payload.to, subject: payload.subject });
    return true;
  } catch (err) {
    log.warn("email send error", {
      subject: payload.subject,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
