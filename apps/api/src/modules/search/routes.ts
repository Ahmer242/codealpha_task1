import type { RequestHandler, Router } from "express";
import { searchUsersQuerySchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { SearchController } from "./controller.js";

export function registerSearchRoutes(
  router: Router,
  controller: SearchController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.get(
    "/search/users",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.searchUsername,
    validateRequest({ query: searchUsersQuerySchema }),
    controller.searchUsers,
  );
}
