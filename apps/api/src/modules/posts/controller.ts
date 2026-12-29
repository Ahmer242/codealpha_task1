import type { Request, Response } from "express";
import {
  unauthenticatedError,
  type CreatePostInput,
  type CursorQuery,
  type UpdatePostInput,
} from "@circle/shared";
import { readIdempotencyKeyHeader } from "../../lib/idempotency.js";
import type { PostService } from "./service.js";

export interface PostController {
  createPost: (req: Request, res: Response) => Promise<void>;
  getPost: (req: Request, res: Response) => Promise<void>;
  updatePost: (req: Request, res: Response) => Promise<void>;
  deletePost: (req: Request, res: Response) => Promise<void>;
  listUserPosts: (req: Request, res: Response) => Promise<void>;
}

export function createPostController(service: PostService): PostController {
  return {
    async createPost(req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const idempotencyKey = readIdempotencyKeyHeader(req);
      const body = res.locals.input?.body as CreatePostInput;
      const result = await service.createPost(userId, body, idempotencyKey);
      res.status(result.status).json(result.body);
    },

    async getPost(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      const data = await service.getPost(viewerId, params.id);
      res.status(200).json({ data });
    },

    async updatePost(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      const body = res.locals.input?.body as UpdatePostInput;
      const data = await service.updatePost(userId, params.id, body);
      res.status(200).json({ data });
    },

    async deletePost(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      await service.deletePost(userId, params.id);
      res.status(204).send();
    },

    async listUserPosts(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { username: string };
      const query = res.locals.input?.query as CursorQuery;
      const result = await service.listUserPosts({
        viewerId,
        username: params.username,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },
  };
}
