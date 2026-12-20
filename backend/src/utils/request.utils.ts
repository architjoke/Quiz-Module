import type { Request } from "express";
import type { ZodType, z } from "zod";
import { ApiError } from "../lib/ApiError.js";

/** The authenticated user. Throws 401 if `authenticate` did not run. */
export const requireUser = (req: Request) => {
  if (!req.user) throw ApiError.unauthorized();
  return req.user;
};

/**
 * Parses `req.params` with a schema inside a controller (ZodError -> 400 via the
 * error handler). For routes that only declare body validation.
 */
export const parseParams = <S extends ZodType>(
  req: Request,
  schema: S
): z.infer<S> => schema.parse(req.params);

/** Typed access to values replaced by the `validate` middleware. */
export const validated = {
  body: <T>(req: Request) => req.body as T,
  query: <T>(req: Request) => req.query as unknown as T,
  params: <T>(req: Request) => req.params as unknown as T,
};
