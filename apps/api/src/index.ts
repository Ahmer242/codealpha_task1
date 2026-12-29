import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";
import { loadDotenvIfPresent, parseApiEnv } from "./lib/env.js";
import { createLogger } from "./lib/logger.js";
import { createPrismaClient } from "./lib/prisma.js";

export function startServer(): void {
  loadDotenvIfPresent();
  const env = parseApiEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);
  const prisma = createPrismaClient(env.DATABASE_URL);

  const app = createApp({
    prisma,
    logger,
    webOrigins: env.WEB_ORIGINS,
    supabaseUrl: env.SUPABASE_URL,
    supabaseSecretKey: env.SUPABASE_SECRET_KEY,
    gitSha: env.RESOLVED_GIT_SHA,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    requestTimeoutMs: env.REQUEST_TIMEOUT_MS,
  });

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, gitSha: env.RESOLVED_GIT_SHA }, "Circle API listening");
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, "Shutting down gracefully");

    const forceTimer = setTimeout(() => {
      logger.error("Forced exit after shutdown timeout");
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(() => {
      void prisma.$disconnect().finally(() => {
        clearTimeout(forceTimer);
        logger.info("Shutdown complete");
        process.exit(0);
      });
    });
  };

  process.on("SIGTERM", () => {
    shutdown("SIGTERM");
  });
  process.on("SIGINT", () => {
    shutdown("SIGINT");
  });
  process.on("uncaughtException", (error) => {
    logger.fatal({ err: error }, "Uncaught exception; exiting");
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    logger.fatal({ err: reason }, "Unhandled rejection; exiting");
    process.exit(1);
  });
}

const isEntrypoint =
  typeof process.argv[1] === "string" && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  startServer();
}
