import type { Response } from "express";
import { COOKIES, HTTP_STATUS } from "../config/constants.js";
import { env } from "../config/env.js";
import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as authService from "../services/auth.service.js";
import { clearRefreshCookie, setRefreshCookie } from "../utils/cookie.utils.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  ResetPasswordInput,
} from "../validators/auth.validators.js";

const respondWithSession = (
  res: Response,
  session: authService.AuthSession,
  statusCode: number,
  message: string
) => {
  setRefreshCookie(res, session.refreshToken, session.refreshTokenExpiresAt);
  return sendSuccess(
    res,
    {
      user: session.user,
      accessToken: session.accessToken,
      ...(env.EXPOSE_REFRESH_TOKEN_IN_BODY
        ? { refreshToken: session.refreshToken }
        : {}),
    },
    { statusCode, message }
  );
};

export const register = asyncHandler(async (req, res) => {
  const session = await authService.register(
    validated.body<RegisterInput>(req)
  );
  return respondWithSession(
    res,
    session,
    HTTP_STATUS.CREATED,
    "Registration successful"
  );
});

export const login = asyncHandler(async (req, res) => {
  const session = await authService.login(validated.body<LoginInput>(req));
  return respondWithSession(res, session, HTTP_STATUS.OK, "Login successful");
});

export const refresh = asyncHandler(async (req, res) => {
  const body = validated.body<RefreshInput>(req);
  const token: string | undefined =
    req.cookies?.[COOKIES.REFRESH_COOKIE_NAME] ?? body.refreshToken;

  try {
    const session = await authService.refresh(token);
    return respondWithSession(res, session, HTTP_STATUS.OK, "Token refreshed");
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }
});

export const logout = asyncHandler(async (req, res) => {
  const body = validated.body<RefreshInput>(req);
  const token: string | undefined =
    req.cookies?.[COOKIES.REFRESH_COOKIE_NAME] ?? body.refreshToken;

  await authService.logout(token);
  clearRefreshCookie(res);
  return sendSuccess(res, null, { message: "Logged out" });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(
    validated.body<ForgotPasswordInput>(req)
  );
  return sendSuccess(res, null, { message: result.message });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(
    validated.body<ResetPasswordInput>(req)
  );
  clearRefreshCookie(res);
  return sendSuccess(res, null, { message: result.message });
});

export const me = asyncHandler(async (req, res) => {
  const user = await authService.getMe(requireUser(req).id);
  return sendSuccess(res, { user });
});
