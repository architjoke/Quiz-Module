import { ERROR_CODES, HTTP_STATUS } from "../config/constants.js";

/**
 * Operational (expected) error. The centralized error handler serializes it as
 * `{ success: false, error: { code, message, details? } }`.
 */
export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly isOperational = true;

  constructor(
    statusCode: number,
    message: string,
    code: string = ERROR_CODES.INTERNAL_SERVER_ERROR,
    details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, ApiError);
  }

  static badRequest(
    message: string,
    code: string = ERROR_CODES.VALIDATION_ERROR,
    details?: unknown
  ) {
    return new ApiError(HTTP_STATUS.BAD_REQUEST, message, code, details);
  }

  static unauthorized(
    message = "Authentication required",
    code: string = ERROR_CODES.UNAUTHORIZED
  ) {
    return new ApiError(HTTP_STATUS.UNAUTHORIZED, message, code);
  }

  static forbidden(
    message = "You do not have access to this resource",
    code: string = ERROR_CODES.FORBIDDEN
  ) {
    return new ApiError(HTTP_STATUS.FORBIDDEN, message, code);
  }

  static notFound(
    message = "Resource not found",
    code: string = ERROR_CODES.NOT_FOUND
  ) {
    return new ApiError(HTTP_STATUS.NOT_FOUND, message, code);
  }

  static conflict(
    message: string,
    code: string = ERROR_CODES.CONFLICT,
    details?: unknown
  ) {
    return new ApiError(HTTP_STATUS.CONFLICT, message, code, details);
  }
}
