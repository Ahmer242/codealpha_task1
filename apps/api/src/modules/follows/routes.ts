import type { RequestHandler, Router } from "express";
import { cursorQuerySchema, idParamSchema, usernameRouteParamSchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { FollowController } from "./controller.js";

export function registerFollowRoutes(
  router: Router,
  controller: FollowController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.put(
    "/users/:id/follow",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.likesFollows,
    validateRequest({ params: idParamSchema }),
    controller.followUser,
  );

  router.delete(
    "/users/:id/follow",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.likesFollows,
    validateRequest({ params: idParamSchema }),
    controller.unfollowUser,
  );

  router.get(
    "/users/:username/followers",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ params: usernameRouteParamSchema, query: cursorQuerySchema }),
    controller.listFollowers,
  );

  router.get(
    "/users/:username/following",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ params: usernameRouteParamSchema, query: cursorQuerySchema }),
    controller.listFollowing,
  );

  router.get(
    "/suggestions",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    controller.listSuggestions,
  );
}
