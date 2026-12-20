import process from "node:process";
import { logger } from "../config/logger.js";
import { ApiError } from "../lib/ApiError.js";

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

const isEnabled = (): boolean =>
  process.env.EMAIL_ENABLED?.trim().toLowerCase() === "true";

/**
 * Optional outbound email helper.
 * Password reset currently does not call this — enable later with EMAIL_ENABLED=true
 * and provider credentials (Resend today).
 */
export const sendEmail = async (input: SendEmailInput): Promise<boolean> => {
  if (!isEnabled()) {
    logger.debug("Email skipped (EMAIL_ENABLED is not true)", { to: input.to });
    return false;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    logger.warn("Email enabled but RESEND_API_KEY / EMAIL_FROM is missing");
    return false;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      ...(process.env.EMAIL_REPLY_TO?.trim()
        ? { reply_to: process.env.EMAIL_REPLY_TO.trim() }
        : {}),
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => undefined);
    throw new ApiError(
      500,
      "Failed to send email",
      "EMAIL_SEND_FAILED",
      detail
    );
  }

  return true;
};
