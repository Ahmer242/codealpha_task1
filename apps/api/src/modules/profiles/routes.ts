import { Router, type RequestHandler } from "express";
import {
  onboardingInputSchema,
  updateProfileInputSchema,
  usernameRouteParamSchema,
} from "@circle/shared";
import { validateRequest } from "../../middleware/security.js";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import type { ProfileController } from "./controller.js";

export function registerProfileRoutes(
  router: Router,
  controller: ProfileController,
  deps: {
    authenticate: RequestHandler;
    requireNotDeleting: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.get(
    "/me",
    deps.authenticate,
    deps.requireNotDeleting,
    deps.limiters.reads,
    controller.getMe,
  );

  router.post(
    "/me/onboarding",
    deps.authenticate,
    deps.requireNotDeleting,
    deps.limiters.posts,
    validateRequest({ body: onboardingInputSchema }),
    controller.completeOnboarding,
  );

  router.patch(
    "/me",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.posts,
    validateRequest({ body: updateProfileInputSchema }),
    controller.updateMe,
  );

  router.get(
    "/usernames/:username/availability",
    deps.authenticate,
    deps.requireNotDeleting,
    deps.limiters.searchUsername,
    validateRequest({ params: usernameRouteParamSchema }),
    controller.checkUsernameAvailability,
  );

  router.get(
    "/users/:username",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ params: usernameRouteParamSchema }),
    controller.getPublicProfile,
  );
}
