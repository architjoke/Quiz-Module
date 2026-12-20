import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { APP, ERROR_CODES, HTTP_STATUS } from "./config/constants.js";
import { env } from "./config/env.js";
import { sendError, sendSuccess } from "./lib/ApiResponse.js";
import { prisma } from "./lib/prisma.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { apiRateLimiter } from "./middlewares/rateLimit.js";
import { requestLogger } from "./middlewares/requestLogger.js";
import routes from "./routes/index.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);

app.use(requestLogger);
app.use(helmet());
app.use(
  cors({
    // Requests without an Origin header (curl, server-to-server, mobile) are allowed.
    origin: (origin, callback) => {
      callback(null, !origin || env.CORS_ORIGINS.includes(origin));
    },
    credentials: env.CORS_CREDENTIALS,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  })
);
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: env.REQUEST_BODY_LIMIT }));

/** Cheap liveness probe — does not touch the database. */
app.get("/health", (_req, res) =>
  sendSuccess(res, {
    status: "ok",
    service: APP.NAME,
  })
);

/** Readiness probe — verifies PostgreSQL connectivity. */
app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return sendSuccess(res, { status: "ready", database: "up" });
  } catch {
    return sendError(
      res,
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      "Database unavailable",
      ERROR_CODES.SERVICE_UNAVAILABLE
    );
  }
});

app.use(env.API_PREFIX, apiRateLimiter, routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
