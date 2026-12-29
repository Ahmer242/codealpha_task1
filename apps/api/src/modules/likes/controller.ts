import type { Request, Response } from "express";
import { unauthenticatedError } from "@circle/shared";
import type { LikeService } from "./service.js";

export interface LikeController {
  likePost: (req: Request, res: Response) => Promise<void>;
  unlikePost: (req: Request, res: Response) => Promise<void>;
}

export function createLikeController(service: LikeService): LikeController {
  return {
    async likePost(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      const data = await service.likePost(userId, params.id);
      res.status(200).json({ data });
    },

    async unlikePost(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      const data = await service.unlikePost(userId, params.id);
      res.status(200).json({ data });
    },
  };
}
