import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { ERROR_CODES, USER_STATUS } from "../config/constants.js";
import { env } from "../config/env.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { verifyToken } from "../utils/token.utils.js";
import { resolvePrimaryRole } from "../services/user.service.js";

export interface AccessTokenPayload {
  userId: string;
  role: string;
  email: string;
}

const extractBearerToken = (header: string | undefined): string | null => {
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (
    !scheme ||
    scheme.toLowerCase() !== "bearer" ||
    !token ||
    rest.length > 0
  ) {
    return null;
  }
  return token;
};

/** Requires `Authorization: Bearer <access token>` and populates `req.user`. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return next(
      ApiError.unauthorized("Missing or malformed Authorization header")
    );
  }

  try {
    const payload = verifyToken(token, env.JWT_ACCESS_SECRET);
    const { userId } = payload as Partial<AccessTokenPayload>;

    if (typeof userId !== "string") {
      return next(ApiError.unauthorized("Invalid access token"));
    }

    // Re-check status + role against the DB so suspensions / deletions take effect
    // before the access token naturally expires.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        status: true,
        userRoles: { select: { role: { select: { name: true } } } },
      },
    });

    if (!user || user.status === USER_STATUS.DELETED) {
      return next(ApiError.unauthorized("Invalid access token"));
    }
    if (user.status === USER_STATUS.SUSPENDED) {
      return next(
        ApiError.forbidden("Your account is suspended", "ACCOUNT_SUSPENDED")
      );
    }
    if (user.status !== USER_STATUS.ACTIVE) {
      return next(ApiError.unauthorized("Account is not available"));
    }

    const role = resolvePrimaryRole(
      user.userRoles.map((entry) => entry.role.name)
    );
    if (!role) {
      return next(
        ApiError.forbidden(
          "No role assigned to this account",
          "NO_ROLE_ASSIGNED"
        )
      );
    }

    req.user = { id: user.id, role, email: user.email };
    return next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return next(
        ApiError.unauthorized(
          "Access token has expired",
          ERROR_CODES.TOKEN_EXPIRED
        )
      );
    }
    return next(ApiError.unauthorized("Invalid access token"));
  }
};
