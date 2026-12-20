import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prisma CLI (migrate/db push/introspect) must use a direct connection.
// App runtime uses the (optionally pooled) DATABASE_URL via the pg driver adapter.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Used by `prisma db seed` and `prisma migrate reset`.
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DIRECT_URL"),
  },
});
