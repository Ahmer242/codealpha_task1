import type { Request, Response } from "express";
import { unauthenticatedError, type FeedQuery } from "@circle/shared";
import type { FeedService } from "./service.js";

export interface FeedController {
  listFeed: (req: Request, res: Response) => Promise<void>;
}

export function createFeedController(service: FeedService): FeedController {
  return {
    async listFeed(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const query = res.locals.input?.query as FeedQuery;
      const result = await service.listFeed({
        viewerId,
        scope: query.scope,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },
  };
}
