import type { RequestHandler, Router } from "express";
import { createReportInputSchema, cursorQuerySchema, idParamSchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { ModerationController } from "./controller.js";

export function registerModerationRoutes(
  router: Router,
  controller: ModerationController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.put(
    "/users/:id/block",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.likesFollows,
    validateRequest({ params: idParamSchema }),
    controller.blockUser,
  );

  router.delete(
    "/users/:id/block",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.likesFollows,
    validateRequest({ params: idParamSchema }),
    controller.unblockUser,
  );

  router.get(
    "/me/blocks",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ query: cursorQuerySchema }),
    controller.listBlocks,
  );

  router.post(
    "/reports",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reports,
    validateRequest({ body: createReportInputSchema }),
    controller.createReport,
  );
}
