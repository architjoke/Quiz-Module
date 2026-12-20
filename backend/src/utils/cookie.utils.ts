import type { CookieOptions, Response } from "express";
import { COOKIES } from "../config/constants.js";
import { env } from "../config/env.js";

/** Scope the refresh cookie to auth routes so it is not sent on every API call. */
const refreshCookiePath = `${env.API_PREFIX.replace(/\/+$/, "")}/auth`;

const baseOptions = (): CookieOptions => ({
  httpOnly: true,
  // Never allow insecure cookies in production, even if COOKIE_SECURE=false.
  secure: env.isProduction ? true : env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAME_SITE,
  path: refreshCookiePath,
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
});

export const setRefreshCookie = (
  res: Response,
  token: string,
  expiresAt: Date
): void => {
  res.cookie(COOKIES.REFRESH_COOKIE_NAME, token, {
    ...baseOptions(),
    expires: expiresAt,
  });
};

export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(COOKIES.REFRESH_COOKIE_NAME, baseOptions());
};
