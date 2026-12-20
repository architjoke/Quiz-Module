import bcrypt from "bcryptjs";

const DEFAULT_ROUNDS = 12;

/**
 * Reads BCRYPT_ROUNDS straight from process.env (instead of config/env.ts) so
 * scripts such as the seed can hash passwords without requiring the full
 * application environment (JWT secrets etc.).
 */
const getSaltRounds = (): number => {
  const parsed = Number.parseInt(process.env.BCRYPT_ROUNDS ?? "", 10);
  if (Number.isNaN(parsed)) return DEFAULT_ROUNDS;
  return Math.min(Math.max(parsed, 4), 15);
};

export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, getSaltRounds());
};

export const comparePassword = async (
  password: string,
  hashedPassword: string
): Promise<boolean> => {
  return bcrypt.compare(password, hashedPassword);
};
