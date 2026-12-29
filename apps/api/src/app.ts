import express, { Router, type Express, type RequestHandler } from "express";
import type { JWTVerifyGetKey } from "jose";
import type { Logger } from "pino";
import type { PrismaClient } from "./generated/prisma/client.js";
import { createHttpLogger } from "./lib/logger.js";
import { buildOpenApiDocument } from "./lib/openapi.js";
import { createSupabaseAdmin } from "./lib/supabase.js";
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
import { createCommentController } from "./modules/comments/controller.js";
import { createCommentRepository } from "./modules/comments/repository.js";
import { registerCommentRoutes } from "./modules/comments/routes.js";
import { createCommentService } from "./modules/comments/service.js";
import { createHealthController } from "./modules/health/controller.js";
import { createHealthRepository } from "./modules/health/repository.js";
import { createHealthRouter } from "./modules/health/routes.js";
import { createHealthService } from "./modules/health/service.js";
import { createMediaController } from "./modules/media/controller.js";
import {
  createMediaRepository,
  createSupabaseMediaStorage,
  type MediaStorage,
} from "./modules/media/repository.js";
import { createMediaRouter } from "./modules/media/routes.js";
import { createMediaService } from "./modules/media/service.js";
import { createPostController } from "./modules/posts/controller.js";
import { createPostRepository } from "./modules/posts/repository.js";
import { registerPostRoutes } from "./modules/posts/routes.js";
import { createPostService } from "./modules/posts/service.js";
import { createProfileController } from "./modules/profiles/controller.js";
import { createProfileRepository } from "./modules/profiles/repository.js";
import { registerProfileRoutes } from "./modules/profiles/routes.js";
import { createProfileService } from "./modules/profiles/service.js";

export interface AppDependencies {
  prisma: PrismaClient;
  logger: Logger;
  webOrigins: string[];
  supabaseUrl: string;
  supabaseSecretKey?: string;
  mediaStorage?: MediaStorage;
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

function createNoopMediaStorage(): MediaStorage {
  return {
    createSignedUploadUrl: () => Promise.reject(new Error("Media storage not configured")),
    downloadTmpObject: () => Promise.reject(new Error("Media storage not configured")),
    uploadPublicMedia: () => Promise.reject(new Error("Media storage not configured")),
    removePublicMedia: () => Promise.resolve(),
    removeTmpObject: () => Promise.resolve(),
  };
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

  const storage =
    deps.mediaStorage ??
    (deps.supabaseSecretKey
      ? createSupabaseMediaStorage(createSupabaseAdmin(deps.supabaseUrl, deps.supabaseSecretKey))
      : createNoopMediaStorage());

  const mediaRepository = createMediaRepository(deps.prisma);
  const mediaService = createMediaService(mediaRepository, storage);
  const mediaController = createMediaController(mediaService);

  const profileRepository = createProfileRepository(deps.prisma);
  const profileService = createProfileService(profileRepository, mediaService, deps.supabaseUrl);
  const profileController = createProfileController(profileService);

  const postRepository = createPostRepository(deps.prisma);
  const postService = createPostService(
    deps.prisma,
    postRepository,
    mediaService,
    deps.supabaseUrl,
  );
  const postController = createPostController(postService);

  const commentRepository = createCommentRepository(deps.prisma);
  const commentService = createCommentService(deps.prisma, commentRepository, deps.supabaseUrl);
  const commentController = createCommentController(commentService);

  const v1Router = Router();
  v1Router.get("/openapi.json", limiters.reads, (_req, res) => {
    res.status(200).json(openApiDoc);
  });

  v1Router.use(
    "/uploads",
    createMediaRouter(mediaController, {
      authenticate,
      requireProfile,
      uploadLimiter: limiters.uploads,
    }),
  );

  registerProfileRoutes(v1Router, profileController, {
    authenticate,
    requireNotDeleting,
    requireProfile,
    limiters,
  });

  registerPostRoutes(v1Router, postController, {
    authenticate,
    requireProfile,
    limiters,
  });

  registerCommentRoutes(v1Router, commentController, {
    authenticate,
    requireProfile,
    limiters,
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
