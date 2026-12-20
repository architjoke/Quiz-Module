import type { ErrorRequestHandler, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { ERROR_CODES, HTTP_STATUS } from "../config/constants.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { ApiError } from "../lib/ApiError.js";
import { sendError } from "../lib/ApiResponse.js";
import { formatZodIssues } from "./validate.js";

interface NormalizedError {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

const hasStringProp = (
  value: unknown,
  key: string
): value is Record<string, string> =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Record<string, unknown>)[key] === "string";

const normalizeError = (error: unknown): NormalizedError => {
  if (error instanceof ApiError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Request validation failed",
      details: formatZodIssues(error),
    };
  }

  if (error instanceof jwt.TokenExpiredError) {
    return {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.TOKEN_EXPIRED,
      message: "Token has expired",
    };
  }

  if (error instanceof jwt.JsonWebTokenError) {
    return {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
      message: "Invalid token",
    };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        return {
          statusCode: HTTP_STATUS.CONFLICT,
          code: ERROR_CODES.CONFLICT,
          message: "A record with the same unique value already exists",
        };
      case "P2025":
        return {
          statusCode: HTTP_STATUS.NOT_FOUND,
          code: ERROR_CODES.NOT_FOUND,
          message: "Resource not found",
        };
      case "P2003":
        return {
          statusCode: HTTP_STATUS.CONFLICT,
          code: ERROR_CODES.CONFLICT,
          message: "The operation conflicts with related records",
        };
      default:
        break;
    }
  }

  // body-parser / http-errors style errors (malformed JSON, payload too large, ...)
  if (hasStringProp(error, "type") && error.type === "entity.parse.failed") {
    return {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: "Malformed JSON request body",
    };
  }
  if (hasStringProp(error, "type") && error.type === "entity.too.large") {
    return {
      statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: "Request body is too large",
    };
  }

  return {
    statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code: ERROR_CODES.INTERNAL_SERVER_ERROR,
    message:
      !env.isProduction && error instanceof Error
        ? error.message
        : "Internal server error",
  };
};

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const normalized = normalizeError(error);

  const logContext = {
    method: req.method,
    path: req.originalUrl,
    statusCode: normalized.statusCode,
    code: normalized.code,
    userId: req.user?.id,
  };

  if (normalized.statusCode >= 500) {
    logger.error(error instanceof Error ? error.message : "Unhandled error", {
      ...logContext,
      stack: error instanceof Error ? error.stack : undefined,
    });
  } else {
    logger.debug(normalized.message, logContext);
  }

  return sendError(
    res,
    normalized.statusCode,
    normalized.message,
    normalized.code,
    normalized.details
  );
};
