import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import type { PoolConfig } from "pg";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function buildPoolConfig(connectionString: string): PoolConfig {
  const needsSsl =
    /supabase\.(co|com)/i.test(connectionString) ||
    /rds\.amazonaws\.com/i.test(connectionString) ||
    /sslmode=(require|verify-full|verify-ca)/i.test(connectionString) ||
    process.env.DB_SSL === "true";

  // Default: verify TLS certificates. Opt out only with DB_SSL_REJECT_UNAUTHORIZED=false
  // (some local tunnels / self-signed lab setups).
  const rejectUnauthorized =
    process.env.DB_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase() !== "false";

  return {
    connectionString,
    ...(needsSsl ? { ssl: { rejectUnauthorized } } : {}),
  };
}

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is missing. Set the Supabase pooler URL in backend/.env."
    );
  }

  return new PrismaClient({
    adapter: new PrismaPg(buildPoolConfig(connectionString)),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

/** Lazily connects so imports don't crash when DATABASE_URL is unset. */
export const prisma =
  globalForPrisma.prisma ??
  new Proxy({} as PrismaClient, {
    get(_target, prop, receiver) {
      const client = (globalForPrisma.prisma ??= createPrismaClient());
      const value = Reflect.get(client, prop, receiver);
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
