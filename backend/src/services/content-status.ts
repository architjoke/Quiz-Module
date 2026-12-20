import { CONTENT_STATUS } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";

const ALLOWED: Record<string, readonly string[]> = {
  [CONTENT_STATUS.DRAFT]: [
    CONTENT_STATUS.IN_REVIEW,
    CONTENT_STATUS.PUBLISHED,
    CONTENT_STATUS.ARCHIVED,
  ],
  [CONTENT_STATUS.IN_REVIEW]: [
    CONTENT_STATUS.DRAFT,
    CONTENT_STATUS.PUBLISHED,
    CONTENT_STATUS.ARCHIVED,
  ],
  [CONTENT_STATUS.PUBLISHED]: [CONTENT_STATUS.ARCHIVED, CONTENT_STATUS.DRAFT],
  [CONTENT_STATUS.ARCHIVED]: [CONTENT_STATUS.DRAFT],
};

/** Ensures content status transitions follow the Draft → Review → Published → Archived lifecycle. */
export const assertContentStatusTransition = (
  from: string,
  to: string
): void => {
  if (from === to) return;
  const next = ALLOWED[from];
  if (!next?.includes(to)) {
    throw ApiError.badRequest(
      `Cannot transition content status from ${from} to ${to}`,
      "INVALID_STATUS_TRANSITION"
    );
  }
};
