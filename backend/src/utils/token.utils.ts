import jwt, { SignOptions } from "jsonwebtoken";
import crypto from "crypto";

export const generateAccessToken = (
  payload: object,
  secret: string,
  expiresIn: string
): string => {
  return jwt.sign(payload, secret, { expiresIn } as SignOptions);
};

export const generateRefreshToken = (
  payload: object,
  secret: string,
  expiresIn: string
): string => {
  return jwt.sign(payload, secret, { expiresIn } as SignOptions);
};

export const verifyToken = (
  token: string,
  secret: string
): Record<string, unknown> => {
  const decoded = jwt.verify(token, secret);
  if (typeof decoded === "string") {
    throw new jwt.JsonWebTokenError("Unexpected token payload");
  }
  return decoded as Record<string, unknown>;
};

/** Reads the `exp` claim (seconds since epoch) as a Date without verifying. */
export const getTokenExpiry = (token: string): Date | null => {
  const decoded = jwt.decode(token);
  if (
    decoded &&
    typeof decoded === "object" &&
    typeof decoded.exp === "number"
  ) {
    return new Date(decoded.exp * 1000);
  }
  return null;
};

export const generateRandomToken = (bytes = 32): string => {
  return crypto.randomBytes(bytes).toString("hex");
};

/** SHA-256 hex digest (64 chars). Used to store refresh / reset tokens at rest. */
export const hashToken = (token: string): string => {
  return crypto.createHash("sha256").update(token).digest("hex");
};
