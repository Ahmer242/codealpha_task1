import express, { Router, type Express, type RequestHandler } from "express";
import type { JWTVerifyGetKey } from "jose";
import type { Logger } from "pino";
import type { PrismaClient } from "./generated/prisma/client.js";
import { createHttpLogger } from "./lib/logger.js";
import { buildOpenApiDocument } from "./lib/openapi.js";
import {
  createAuthenticateMiddleware,
  createRequireNotDeletingMiddleware,
  createRequireProfileMiddleware,
} from "./middleware/auth.js";
import { createErrorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createRateLimiters, type RateLimiterSet } from "./middleware/rate-limit.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { createSecurityMiddleware } from "./middleware/security.js";
import { createTimeoutMiddleware } from "./middleware/timeout.js";
import { createHealthController } from "./modules/health/controller.js";
import { createHealthRepository } from "./modules/health/repository.js";
import { createHealthRouter } from "./modules/health/routes.js";
import { createHealthService } from "./modules/health/service.js";

export interface AppDependencies {
  prisma: PrismaClient;
  logger: Logger;
  webOrigins: string[];
  supabaseUrl: string;
  gitSha: string;
  trustProxyHops: number;
  requestTimeoutMs: number;
  getKey?: JWTVerifyGetKey;
  rateLimitMultiplier?: number;
  mountV1Routes?: (ctx: {
    router: Router;
    authenticate: RequestHandler;
    requireNotDeleting: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  }) => void;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();

  app.set("trust proxy", deps.trustProxyHops);
  app.disable("x-powered-by");

  app.use(requestIdMiddleware);
  app.use(createHttpLogger(deps.logger));
  app.use(createTimeoutMiddleware(deps.requestTimeoutMs));
  app.use(...createSecurityMiddleware(deps.webOrigins));

  const healthRepository = createHealthRepository(deps.prisma);
  const healthService = createHealthService(healthRepository, deps.gitSha);
  const healthController = createHealthController(healthService);
  app.use("/health", createHealthRouter(healthController));

  const openApiDoc = buildOpenApiDocument();
  const limiters = createRateLimiters({ multiplier: deps.rateLimitMultiplier });
  const authenticate = createAuthenticateMiddleware({
    supabaseUrl: deps.supabaseUrl,
    getKey: deps.getKey,
  });
  const requireNotDeleting = createRequireNotDeletingMiddleware(deps.prisma);
  const requireProfile = createRequireProfileMiddleware(deps.prisma);

  const v1Router = Router();
  v1Router.get("/openapi.json", limiters.reads, (_req, res) => {
    res.status(200).json(openApiDoc);
  });

  if (deps.mountV1Routes) {
    deps.mountV1Routes({
      router: v1Router,
      authenticate,
      requireNotDeleting,
      requireProfile,
      limiters,
    });
  }

  app.use("/v1", v1Router);
  app.use("/{*splat}", notFoundHandler);
  app.use(createErrorHandler(deps.logger));

  return app;
}
