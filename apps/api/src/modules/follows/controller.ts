import type { Request, Response } from "express";
import { unauthenticatedError, type CursorQuery } from "@circle/shared";
import type { FollowService } from "./service.js";

export interface FollowController {
  followUser: (req: Request, res: Response) => Promise<void>;
  unfollowUser: (req: Request, res: Response) => Promise<void>;
  listFollowers: (req: Request, res: Response) => Promise<void>;
  listFollowing: (req: Request, res: Response) => Promise<void>;
  listSuggestions: (req: Request, res: Response) => Promise<void>;
}

export function createFollowController(service: FollowService): FollowController {
  return {
    async followUser(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      await service.followUser(viewerId, params.id);
      res.status(204).send();
    },

    async unfollowUser(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      await service.unfollowUser(viewerId, params.id);
      res.status(204).send();
    },

    async listFollowers(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { username: string };
      const query = res.locals.input?.query as CursorQuery;
      const result = await service.listFollowers({
        viewerId,
        username: params.username,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },

    async listFollowing(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { username: string };
      const query = res.locals.input?.query as CursorQuery;
      const result = await service.listFollowing({
        viewerId,
        username: params.username,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },

    async listSuggestions(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const data = await service.listSuggestions(viewerId);
      res.status(200).json({ data });
    },
  };
}
