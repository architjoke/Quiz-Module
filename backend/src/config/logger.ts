import winston from "winston";
import { env } from "./env.js";

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const devFormat = printf(
  ({ level, message, timestamp: ts, stack, ...meta }) => {
    const rest = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : "";
    return `${ts} ${level}: ${stack ?? message}${rest}`;
  }
);

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  silent: env.isTest,
  defaultMeta: { service: "cma-api" },
  format: env.isProduction
    ? combine(timestamp(), errors({ stack: true }), json())
    : combine(
        timestamp({ format: "HH:mm:ss" }),
        errors({ stack: true }),
        colorize(),
        devFormat
      ),
  transports: [new winston.transports.Console()],
});
