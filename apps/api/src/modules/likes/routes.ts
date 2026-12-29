import type { RequestHandler, Router } from "express";
import { idParamSchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { LikeController } from "./controller.js";

export function registerLikeRoutes(
  router: Router,
  controller: LikeController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.put(
    "/posts/:id/like",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.likesFollows,
    validateRequest({ params: idParamSchema }),
    controller.likePost,
  );

  router.delete(
    "/posts/:id/like",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.likesFollows,
    validateRequest({ params: idParamSchema }),
    controller.unlikePost,
  );
}
