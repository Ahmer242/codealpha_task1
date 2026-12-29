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
import { createSupabaseAuthAdmin, type AccountAuthAdmin } from "./modules/account/auth-admin.js";
import { createAccountController } from "./modules/account/controller.js";
import { createAccountRepository } from "./modules/account/repository.js";
import { registerAccountRoutes } from "./modules/account/routes.js";
import { createAccountService } from "./modules/account/service.js";
import { createCommentController } from "./modules/comments/controller.js";
import { createCommentRepository } from "./modules/comments/repository.js";
import { registerCommentRoutes } from "./modules/comments/routes.js";
import { createCommentService } from "./modules/comments/service.js";
import { createFeedController } from "./modules/feed/controller.js";
import { createFeedRepository } from "./modules/feed/repository.js";
import { registerFeedRoutes } from "./modules/feed/routes.js";
import { createFeedService } from "./modules/feed/service.js";
import { createFollowController } from "./modules/follows/controller.js";
import { createFollowRepository } from "./modules/follows/repository.js";
import { registerFollowRoutes } from "./modules/follows/routes.js";
import { createFollowService } from "./modules/follows/service.js";
import { createHealthController } from "./modules/health/controller.js";
import { createHealthRepository } from "./modules/health/repository.js";
import { createHealthRouter } from "./modules/health/routes.js";
import { createHealthService } from "./modules/health/service.js";
import { createLikeController } from "./modules/likes/controller.js";
import { createLikeRepository } from "./modules/likes/repository.js";
import { registerLikeRoutes } from "./modules/likes/routes.js";
import { createLikeService } from "./modules/likes/service.js";
import { createMediaController } from "./modules/media/controller.js";
import {
  createMediaRepository,
  createSupabaseMediaStorage,
  type MediaStorage,
} from "./modules/media/repository.js";
import { createMediaRouter } from "./modules/media/routes.js";
import { createMediaService } from "./modules/media/service.js";
import { createModerationController } from "./modules/moderation/controller.js";
import { createModerationRepository } from "./modules/moderation/repository.js";
import { registerModerationRoutes } from "./modules/moderation/routes.js";
import { createModerationService } from "./modules/moderation/service.js";
import { createPostController } from "./modules/posts/controller.js";
import { createPostRepository } from "./modules/posts/repository.js";
import { registerPostRoutes } from "./modules/posts/routes.js";
import { createPostService } from "./modules/posts/service.js";
import { createProfileController } from "./modules/profiles/controller.js";
import { createProfileRepository } from "./modules/profiles/repository.js";
import { registerProfileRoutes } from "./modules/profiles/routes.js";
import { createProfileService } from "./modules/profiles/service.js";
import { createSearchController } from "./modules/search/controller.js";
import { createSearchRepository } from "./modules/search/repository.js";
import { registerSearchRoutes } from "./modules/search/routes.js";
import { createSearchService } from "./modules/search/service.js";

export interface AppDependencies {
  prisma: PrismaClient;
  logger: Logger;
  webOrigins: string[];
  supabaseUrl: string;
  supabaseSecretKey?: string;
  mediaStorage?: MediaStorage;
  authAdmin?: AccountAuthAdmin;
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
    removePublicMediaBatch: () => Promise.resolve(),
    removeTmpObject: () => Promise.resolve(),
    removeTmpObjectsBatch: () => Promise.resolve(),
  };
}

function createNoopAuthAdmin(): AccountAuthAdmin {
  return {
    deleteUser: () => Promise.reject(new Error("Supabase admin auth client not configured")),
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

  const supabaseAdmin = deps.supabaseSecretKey
    ? createSupabaseAdmin(deps.supabaseUrl, deps.supabaseSecretKey)
    : null;

  const storage =
    deps.mediaStorage ??
    (supabaseAdmin ? createSupabaseMediaStorage(supabaseAdmin) : createNoopMediaStorage());

  const authAdmin =
    deps.authAdmin ??
    (supabaseAdmin ? createSupabaseAuthAdmin(supabaseAdmin) : createNoopAuthAdmin());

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

  const likeRepository = createLikeRepository(deps.prisma);
  const likeService = createLikeService(likeRepository);
  const likeController = createLikeController(likeService);

  const followRepository = createFollowRepository(deps.prisma);
  const followService = createFollowService(followRepository, deps.supabaseUrl);
  const followController = createFollowController(followService);

  const feedRepository = createFeedRepository(deps.prisma);
  const feedService = createFeedService(feedRepository, deps.supabaseUrl);
  const feedController = createFeedController(feedService);

  const searchRepository = createSearchRepository(deps.prisma);
  const searchService = createSearchService(searchRepository, deps.supabaseUrl);
  const searchController = createSearchController(searchService);

  const moderationRepository = createModerationRepository(deps.prisma);
  const moderationService = createModerationService(moderationRepository, deps.supabaseUrl);
  const moderationController = createModerationController(moderationService);

  const accountRepository = createAccountRepository(deps.prisma);
  const accountService = createAccountService(
    accountRepository,
    storage,
    authAdmin,
    deps.supabaseUrl,
  );
  const accountController = createAccountController(accountService);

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

  registerLikeRoutes(v1Router, likeController, {
    authenticate,
    requireProfile,
    limiters,
  });

  registerFollowRoutes(v1Router, followController, {
    authenticate,
    requireProfile,
    limiters,
  });

  registerFeedRoutes(v1Router, feedController, {
    authenticate,
    requireProfile,
    limiters,
  });

  registerSearchRoutes(v1Router, searchController, {
    authenticate,
    requireProfile,
    limiters,
  });

  registerModerationRoutes(v1Router, moderationController, {
    authenticate,
    requireProfile,
    limiters,
  });

  registerAccountRoutes(v1Router, accountController, {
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
