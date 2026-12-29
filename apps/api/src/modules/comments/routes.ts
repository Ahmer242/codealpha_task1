import type { RequestHandler, Router } from "express";
import { createCommentInputSchema, cursorQuerySchema, idParamSchema } from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { CommentController } from "./controller.js";

export function registerCommentRoutes(
  router: Router,
  controller: CommentController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.get(
    "/posts/:id/comments",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ params: idParamSchema, query: cursorQuerySchema }),
    controller.listComments,
  );

  router.post(
    "/posts/:id/comments",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.comments,
    validateRequest({ params: idParamSchema, body: createCommentInputSchema }),
    controller.createComment,
  );

  router.delete(
    "/comments/:id",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.comments,
    validateRequest({ params: idParamSchema }),
    controller.deleteComment,
  );
}
