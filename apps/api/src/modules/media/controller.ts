import type { Request, Response } from "express";
import { unauthenticatedError, type CreateUploadUrlInput } from "@circle/shared";
import type { MediaService } from "./service.js";

export interface MediaController {
  createSignedUpload: (req: Request, res: Response) => Promise<void>;
}

export function createMediaController(service: MediaService): MediaController {
  return {
    async createSignedUpload(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const input = res.locals.input?.body as CreateUploadUrlInput;
      const data = await service.createSignedUpload(userId, input);
      res.status(201).json({ data });
    },
  };
}
