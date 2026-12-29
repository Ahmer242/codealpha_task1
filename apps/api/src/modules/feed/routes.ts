import type { RequestHandler, Router } from "express";
import { feedQuerySchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { FeedController } from "./controller.js";

export function registerFeedRoutes(
  router: Router,
  controller: FeedController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.get(
    "/feed",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ query: feedQuerySchema }),
    controller.listFeed,
  );
}
