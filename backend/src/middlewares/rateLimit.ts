import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { ERROR_CODES, HTTP_STATUS } from "../config/constants.js";
import { env } from "../config/env.js";
import { ApiError } from "../lib/ApiError.js";

interface LimiterOptions {
  windowMs: number;
  limit: number;
  message: string;
}

const createLimiter = ({
  windowMs,
  limit,
  message,
}: LimiterOptions): RequestHandler =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => env.isTest,
    handler: (_req, _res, next) => {
      next(
        new ApiError(
          HTTP_STATUS.TOO_MANY_REQUESTS,
          message,
          ERROR_CODES.RATE_LIMITED
        )
      );
    },
  });

/** Generic limiter for the whole API. */
export const apiRateLimiter = createLimiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  message: "Too many requests, please try again later",
});

/** register / login. */
export const authRateLimiter = createLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  message: "Too many authentication attempts, please try again later",
});

/** Refresh uses a separate budget so successful session renewals do not starve login. */
export const refreshRateLimiter = createLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: Math.max(env.AUTH_RATE_LIMIT_MAX * 3, 60),
  message: "Too many refresh attempts, please try again later",
});

/** forgot-password / reset-password: stricter, token guessing & enumeration protection. */
export const passwordResetRateLimiter = createLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: Math.max(3, Math.ceil(env.AUTH_RATE_LIMIT_MAX / 2)),
  message: "Too many password reset attempts, please try again later",
});
