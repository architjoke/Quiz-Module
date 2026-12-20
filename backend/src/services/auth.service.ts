import { randomUUID } from "node:crypto";
import { ERROR_CODES, ROLES, USER_STATUS } from "../config/constants.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { comparePassword, hashPassword } from "../utils/password.utils.js";
import { normalizeEmail } from "../utils/string.utils.js";
import {
  generateAccessToken,
  generateRandomToken,
  generateRefreshToken,
  getTokenExpiry,
  hashToken,
  verifyToken,
} from "../utils/token.utils.js";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "../validators/auth.validators.js";
import { sendEmail } from "./email.service.js";
import { publicUserSelect, toPublicUser } from "./user.service.js";

export interface AuthSession {
  user: ReturnType<typeof toPublicUser>;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export const FORGOT_PASSWORD_MESSAGE =
  "If an account exists for that email, password reset instructions have been sent.";

const INVALID_CREDENTIALS = () =>
  new ApiError(401, "Invalid email or password", "INVALID_CREDENTIALS");

const INVALID_REFRESH_TOKEN = () =>
  new ApiError(
    401,
    "Invalid or expired refresh token",
    "INVALID_REFRESH_TOKEN"
  );

const INVALID_RESET_TOKEN = () =>
  new ApiError(
    400,
    "Invalid or expired password reset token",
    "INVALID_RESET_TOKEN"
  );

/**
 * Lazily computed bcrypt hash compared against when the e-mail is unknown so
 * that "no such user" and "wrong password" take comparable time.
 */
let dummyPasswordHash: Promise<string> | undefined;
const getDummyPasswordHash = () =>
  (dummyPasswordHash ??= hashPassword(randomUUID()));

// ─── Token helpers ───────────────────────────────────────────────────────────

interface TokenSubject {
  id: string;
  email: string;
  role: string;
}

const signAccessToken = (subject: TokenSubject): string =>
  generateAccessToken(
    { userId: subject.id, role: subject.role, email: subject.email },
    env.JWT_ACCESS_SECRET,
    env.JWT_ACCESS_EXPIRES_IN
  );

/** Creates a refresh JWT and persists only its SHA-256 hash. */
const issueRefreshToken = async (
  userId: string
): Promise<{ token: string; expiresAt: Date }> => {
  // `jti` guarantees uniqueness even for tokens minted within the same second.
  const token = generateRefreshToken(
    { userId, jti: randomUUID() },
    env.JWT_REFRESH_SECRET,
    env.JWT_REFRESH_EXPIRES_IN
  );
  const expiresAt = getTokenExpiry(token);
  if (!expiresAt) {
    throw new ApiError(
      500,
      "Failed to issue refresh token",
      "TOKEN_ISSUE_FAILED"
    );
  }

  await prisma.refreshToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });

  return { token, expiresAt };
};

const loadUserForSession = async (where: { id: string } | { email: string }) =>
  prisma.user.findUnique({
    where,
    select: { ...publicUserSelect, passwordHash: true },
  });

const buildSession = async (
  user: NonNullable<Awaited<ReturnType<typeof loadUserForSession>>>
): Promise<AuthSession> => {
  const publicUser = toPublicUser(user);
  if (!publicUser.role) {
    throw ApiError.forbidden(
      "No role assigned to this account",
      "NO_ROLE_ASSIGNED"
    );
  }

  const accessToken = signAccessToken({
    id: user.id,
    email: user.email,
    role: publicUser.role,
  });
  const refresh = await issueRefreshToken(user.id);

  return {
    user: publicUser,
    accessToken,
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
  };
};

// ─── Use cases ───────────────────────────────────────────────────────────────

export const register = async (input: RegisterInput): Promise<AuthSession> => {
  const email = normalizeEmail(input.email);

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw ApiError.conflict(
      "Email is already registered",
      "EMAIL_ALREADY_EXISTS"
    );
  }

  const studentRole = await prisma.role.findUnique({
    where: { name: ROLES.STUDENT },
    select: { id: true },
  });
  if (!studentRole) {
    throw new ApiError(
      500,
      "Student role is not configured. Run the database seed.",
      "ROLE_NOT_CONFIGURED"
    );
  }

  const passwordHash = await hashPassword(input.password);

  // A concurrent duplicate registration surfaces as Prisma P2002 -> 409 (errorHandler).
  const created = await prisma.user.create({
    data: {
      email,
      fullName: input.fullName,
      passwordHash,
      status: USER_STATUS.ACTIVE,
      userRoles: { create: { roleId: studentRole.id } },
    },
    select: { id: true },
  });

  const user = await loadUserForSession({ id: created.id });
  if (!user) {
    throw new ApiError(
      500,
      "Failed to load created user",
      "USER_CREATE_FAILED"
    );
  }
  return buildSession(user);
};

export const login = async (input: LoginInput): Promise<AuthSession> => {
  const email = normalizeEmail(input.email);
  const user = await loadUserForSession({ email });

  if (!user || !user.passwordHash) {
    await comparePassword(input.password, await getDummyPasswordHash());
    throw INVALID_CREDENTIALS();
  }

  const passwordOk = await comparePassword(input.password, user.passwordHash);
  if (!passwordOk || user.status === USER_STATUS.DELETED) {
    throw INVALID_CREDENTIALS();
  }
  if (user.status === USER_STATUS.SUSPENDED) {
    throw ApiError.forbidden("Your account is suspended", "ACCOUNT_SUSPENDED");
  }

  return buildSession(user);
};

/**
 * Rotates a refresh token: the presented token is revoked and a new one issued.
 * Presenting an already revoked token is treated as theft -> all sessions revoked.
 */
export const refresh = async (
  rawToken: string | undefined
): Promise<AuthSession> => {
  if (!rawToken) throw INVALID_REFRESH_TOKEN();

  let userId: string;
  try {
    const payload = verifyToken(rawToken, env.JWT_REFRESH_SECRET);
    if (typeof payload.userId !== "string") throw INVALID_REFRESH_TOKEN();
    userId = payload.userId;
  } catch {
    throw INVALID_REFRESH_TOKEN();
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: { id: true, userId: true, expiresAt: true, revokedAt: true },
  });

  if (!stored || stored.userId !== userId) throw INVALID_REFRESH_TOKEN();

  const revokeAllSessions = () =>
    prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

  if (stored.revokedAt) {
    logger.warn("Revoked refresh token reuse detected; revoking all sessions", {
      userId: stored.userId,
    });
    await revokeAllSessions();
    throw INVALID_REFRESH_TOKEN();
  }
  if (stored.expiresAt.getTime() <= Date.now()) throw INVALID_REFRESH_TOKEN();

  const user = await loadUserForSession({ id: stored.userId });
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    await revokeAllSessions();
    throw INVALID_REFRESH_TOKEN();
  }

  // Atomic compare-and-set: only one concurrent request can rotate this token.
  const revoked = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (revoked.count !== 1) {
    // Likely a concurrent refresh race (two tabs), not token theft.
    // Theft is already handled above when revokedAt was already set.
    throw INVALID_REFRESH_TOKEN();
  }

  return buildSession(user);
};

/** Always succeeds; unknown / already revoked tokens are ignored. */
export const logout = async (rawToken: string | undefined): Promise<void> => {
  if (!rawToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
};

/**
 * Never reveals whether the e-mail exists. Sends reset mail when EMAIL_ENABLED;
 * otherwise logs the raw token only when DEBUG_LOG_RESET_TOKENS=true.
 */
export const forgotPassword = async (
  input: ForgotPasswordInput
): Promise<{ message: string }> => {
  const email = normalizeEmail(input.email);
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, status: true, fullName: true },
  });

  if (user && user.status === USER_STATUS.ACTIVE) {
    const rawToken = generateRandomToken(32);
    const expiresAt = new Date(
      Date.now() + env.PASSWORD_RESET_TOKEN_TTL_MINUTES * 60 * 1000
    );

    await prisma.$transaction([
      // Only the most recent reset request is valid.
      prisma.passwordResetToken.deleteMany({
        where: { userId: user.id, usedAt: null },
      }),
      prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashToken(rawToken), expiresAt },
      }),
    ]);

    const resetUrl = `${env.CLIENT_URL.replace(/\/+$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const sent = await sendEmail({
      to: email,
      subject: "Reset your CMA Learning Platform password",
      html: `<p>Hi ${user.fullName},</p><p>Use the link below to reset your password. It expires at ${expiresAt.toISOString()}.</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
    });

    if (
      !sent &&
      env.isDevelopment &&
      process.env.DEBUG_LOG_RESET_TOKENS === "true"
    ) {
      logger.info("Password reset token generated (DEBUG_LOG_RESET_TOKENS)", {
        email,
        token: rawToken,
        expiresAt: expiresAt.toISOString(),
      });
    }
  }

  return { message: FORGOT_PASSWORD_MESSAGE };
};

export const resetPassword = async (
  input: ResetPasswordInput
): Promise<{ message: string }> => {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(input.token) },
    select: {
      id: true,
      userId: true,
      usedAt: true,
      expiresAt: true,
      user: { select: { status: true } },
    },
  });

  if (
    !record ||
    record.usedAt ||
    record.expiresAt.getTime() <= Date.now() ||
    record.user.status !== USER_STATUS.ACTIVE
  ) {
    throw INVALID_RESET_TOKEN();
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    // Compare-and-set so a token can be consumed exactly once.
    const consumed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) throw INVALID_RESET_TOKEN();

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });
    await tx.passwordResetToken.deleteMany({
      where: { userId: record.userId, usedAt: null },
    });
    // Password changed: sign out everywhere.
    await tx.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });
  });

  return {
    message: "Password has been reset. Please sign in with your new password.",
  };
};

export const getMe = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw new ApiError(
      401,
      "Account is not available",
      ERROR_CODES.UNAUTHORIZED
    );
  }
  return toPublicUser(user);
};
