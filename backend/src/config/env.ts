import "dotenv/config";
import { z } from "zod";
import { APP } from "./constants.js";

/** `"true" | "false"` (case-insensitive) -> boolean. */
const booleanString = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.enum(["true", "false"]))
  .transform((value) => value === "true");

const positiveInt = (fallback: number) =>
  z.coerce.number().int().positive().default(fallback);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.coerce.number().int().min(1).max(65535).default(5000),

  API_PREFIX: z.string().default(APP.API_PREFIX),

  CLIENT_URL: z.url().default("http://localhost:5173"),

  // CORS: comma separated list of allowed browser origins.
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173,http://localhost:3000")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean)
    ),
  CORS_CREDENTIALS: booleanString.default(true),

  // Reverse proxy: "false" | "true" (= 1 hop) | hop count | express preset string.
  TRUST_PROXY: z
    .string()
    .default("false")
    .transform((value): boolean | number | string => {
      const normalized = value.trim().toLowerCase();
      if (normalized === "false" || normalized === "") return false;
      if (normalized === "true") return 1;
      const asNumber = Number(normalized);
      return Number.isInteger(asNumber) ? asNumber : value.trim();
    }),

  // Database (Supabase now -> AWS RDS later). Plain PostgreSQL connection strings.
  // DATABASE_URL = application connection (pooled when available)
  // DIRECT_URL   = direct/session connection used by Prisma CLI (migrate)
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().min(1, "DIRECT_URL is required"),
  DB_SSL: booleanString.default(false),

  // JWT (secrets are always required at app runtime)
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

  // Refresh cookie (name is fixed: cma_refresh)
  COOKIE_SECURE: booleanString.optional(),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  COOKIE_DOMAIN: z.string().optional(),
  // Non-browser clients can opt in to receiving the refresh token in the JSON body.
  EXPOSE_REFRESH_TOKEN_IN_BODY: booleanString.default(false),

  // Passwords & recovery
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: positiveInt(30),

  // Request limits
  REQUEST_BODY_LIMIT: z.string().default("1mb"),
  RATE_LIMIT_WINDOW_MS: positiveInt(15 * 60 * 1000),
  RATE_LIMIT_MAX: positiveInt(300),
  AUTH_RATE_LIMIT_WINDOW_MS: positiveInt(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: positiveInt(20),

  // Logging
  LOG_LEVEL: z.enum(["error", "warn", "info", "http", "debug"]).default("info"),
});

/** Empty strings in `.env` (e.g. `COOKIE_DOMAIN=`) are treated as "not set". */
const rawEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== "")
);

const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  console.error(
    "Invalid environment variables:",
    JSON.stringify(z.flattenError(parsed.error).fieldErrors, null, 2)
  );
  process.exit(1);
}

const data = parsed.data;
const isProduction = data.NODE_ENV === "production";

export const env = {
  ...data,
  isProduction,
  isDevelopment: data.NODE_ENV === "development",
  isTest: data.NODE_ENV === "test",
  /** `secure` defaults to true in production; SameSite=None always requires Secure. */
  COOKIE_SECURE:
    (data.COOKIE_SECURE ?? isProduction) || data.COOKIE_SAME_SITE === "none",
} as const;

export type Env = typeof env;
