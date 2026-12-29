import type { RequestHandler, Router } from "express";
import { deleteAccountInputSchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { AccountController } from "./controller.js";

export function registerAccountRoutes(
  router: Router,
  controller: AccountController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.get(
    "/me/export",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.accountActions,
    controller.exportMyData,
  );

  // Repeated DELETE /me must return 202 even when AccountDeletion/DELETING is already present,
  // so only `authenticate` (not `requireProfile`) runs before the controller.
  router.delete(
    "/me",
    deps.authenticate,
    deps.limiters.accountActions,
    validateRequest({ body: deleteAccountInputSchema }),
    controller.deleteAccount,
  );
}
