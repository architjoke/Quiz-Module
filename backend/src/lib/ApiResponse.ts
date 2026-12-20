import type { Response } from "express";
import { ERROR_CODES, HTTP_STATUS } from "../config/constants.js";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export type ResponseMeta = Record<string, unknown> | PaginationMeta;

export interface SuccessOptions {
  statusCode?: number;
  message?: string;
  meta?: ResponseMeta;
}

export interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

/** Success envelope: `{ success: true, data, meta?, message? }` */
export const sendSuccess = <T>(
  res: Response,
  data: T,
  options: SuccessOptions = {}
) => {
  const { statusCode = HTTP_STATUS.OK, message, meta } = options;
  return res.status(statusCode).json({
    success: true,
    data,
    ...(meta !== undefined ? { meta } : {}),
    ...(message !== undefined ? { message } : {}),
  });
};

/** Error envelope: `{ success: false, error: { code, message, details? } }` */
export const sendError = (
  res: Response,
  statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR,
  message = "Internal server error",
  code: string = ERROR_CODES.INTERNAL_SERVER_ERROR,
  details?: unknown
) => {
  const error: ErrorBody = {
    code,
    message,
    ...(details !== undefined && details !== null ? { details } : {}),
  };
  return res.status(statusCode).json({ success: false, error });
};
