import type { RequestHandler } from "express";
import { ApiError } from "../lib/ApiError.js";

/** Role gate. Must run after `authenticate`. */
export const authorize = (...allowedRoles: string[]): RequestHandler => {
  const allowed = new Set(allowedRoles);
  return (req, _res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }
    if (!allowed.has(req.user.role)) {
      return next(ApiError.forbidden());
    }
    return next();
  };
};
