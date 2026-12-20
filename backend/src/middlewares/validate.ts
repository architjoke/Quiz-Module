import type { Request, RequestHandler } from "express";
import type { ZodType } from "zod";
import { ZodError } from "zod";
import { ERROR_CODES } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export const formatZodIssues = (error: ZodError) =>
  error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
    code: issue.code,
  }));

/**
 * Express 5 exposes `req.query` as a getter on the prototype, so parsed values
 * are installed as an own property instead of being assigned.
 */
const replaceRequestProperty = (
  req: Request,
  key: "body" | "query" | "params",
  value: unknown
) => {
  Object.defineProperty(req, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
};

/** Validates (and replaces with the parsed, coerced result) body/query/params. */
export const validate = (schemas: ValidationSchemas): RequestHandler => {
  return (req, _res, next) => {
    try {
      const parsed: Partial<Record<"body" | "query" | "params", unknown>> = {};

      if (schemas.params) parsed.params = schemas.params.parse(req.params);
      if (schemas.query) parsed.query = schemas.query.parse(req.query);
      // Express 5 leaves req.body undefined when no body was sent.
      if (schemas.body) parsed.body = schemas.body.parse(req.body ?? {});

      for (const key of ["params", "query", "body"] as const) {
        if (key in parsed) replaceRequestProperty(req, key, parsed[key]);
      }
      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return next(
          new ApiError(
            400,
            "Request validation failed",
            ERROR_CODES.VALIDATION_ERROR,
            formatZodIssues(error)
          )
        );
      }
      return next(error);
    }
  };
};
