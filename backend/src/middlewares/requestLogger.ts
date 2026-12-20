import morgan from "morgan";
import { logger } from "../config/logger.js";

/** HTTP access log via morgan, routed through winston (level: http). */
export const requestLogger = morgan(
  ":method :url :status :res[content-length] - :response-time ms",
  {
    stream: {
      write: (message: string) => {
        logger.http(message.trim());
      },
    },
    skip: (req) => req.url === "/health",
  }
);
