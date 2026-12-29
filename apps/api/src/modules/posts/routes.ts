import type { RequestHandler, Router } from "express";
import {
  createPostInputSchema,
  cursorQuerySchema,
  idParamSchema,
  updatePostInputSchema,
  usernameRouteParamSchema,
} from "@circle/shared";
import type { RateLimiterSet } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/security.js";
import type { PostController } from "./controller.js";

export function registerPostRoutes(
  router: Router,
  controller: PostController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    limiters: RateLimiterSet;
  },
): void {
  router.post(
    "/posts",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.posts,
    validateRequest({ body: createPostInputSchema }),
    controller.createPost,
  );

  router.get(
    "/posts/:id",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ params: idParamSchema }),
    controller.getPost,
  );

  router.patch(
    "/posts/:id",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.posts,
    validateRequest({ params: idParamSchema, body: updatePostInputSchema }),
    controller.updatePost,
  );

  router.delete(
    "/posts/:id",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.posts,
    validateRequest({ params: idParamSchema }),
    controller.deletePost,
  );

  router.get(
    "/users/:username/posts",
    deps.authenticate,
    deps.requireProfile,
    deps.limiters.reads,
    validateRequest({ params: usernameRouteParamSchema, query: cursorQuerySchema }),
    controller.listUserPosts,
  );
}
