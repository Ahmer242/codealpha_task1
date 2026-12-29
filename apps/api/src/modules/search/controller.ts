import type { Request, Response } from "express";
import { unauthenticatedError, type SearchUsersQuery } from "@circle/shared";
import type { SearchService } from "./service.js";

export interface SearchController {
  searchUsers: (req: Request, res: Response) => Promise<void>;
}

export function createSearchController(service: SearchService): SearchController {
  return {
    async searchUsers(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const query = res.locals.input?.query as SearchUsersQuery;
      const result = await service.searchUsers({
        viewerId,
        query: query.q,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },
  };
}
