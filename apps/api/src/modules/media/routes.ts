import { Router, type RequestHandler } from "express";
import { createUploadUrlInputSchema } from "@circle/shared";
import { validateRequest } from "../../middleware/security.js";
import type { MediaController } from "./controller.js";

export function createMediaRouter(
  controller: MediaController,
  deps: {
    authenticate: RequestHandler;
    requireProfile: RequestHandler;
    uploadLimiter: RequestHandler;
  },
): Router {
  const router = Router();
  router.post(
    "/",
    deps.authenticate,
    deps.requireProfile,
    deps.uploadLimiter,
    validateRequest({ body: createUploadUrlInputSchema }),
    controller.createSignedUpload,
  );
  return router;
}
