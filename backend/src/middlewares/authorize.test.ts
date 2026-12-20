import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NextFunction, Request, Response } from "express";
import { ROLES } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { authorize } from "./authorize.js";

const run = (middleware: ReturnType<typeof authorize>, user: Request["user"]) =>
  new Promise<unknown>((resolve) => {
    const req = { user } as Request;
    const res = {} as Response;
    const next: NextFunction = (error?: unknown) => resolve(error);
    middleware(req, res, next);
  });

describe("authorize", () => {
  it("rejects unauthenticated requests", async () => {
    const error = await run(authorize(ROLES.ADMIN), undefined);
    assert.ok(error instanceof ApiError);
    assert.equal(error.statusCode, 401);
  });

  it("rejects students from admin routes", async () => {
    const error = await run(authorize(ROLES.ADMIN, ROLES.PLATFORM_OWNER), {
      id: "u1",
      email: "s@example.com",
      role: ROLES.STUDENT,
    });
    assert.ok(error instanceof ApiError);
    assert.equal(error.statusCode, 403);
  });

  it("allows admins", async () => {
    const error = await run(authorize(ROLES.ADMIN, ROLES.PLATFORM_OWNER), {
      id: "u1",
      email: "a@example.com",
      role: ROLES.ADMIN,
    });
    assert.equal(error, undefined);
  });
});
