import type { Request, Response } from "express";
import { unauthenticatedError, type CreateCommentInput, type CursorQuery } from "@circle/shared";
import { readIdempotencyKeyHeader } from "../../lib/idempotency.js";
import type { CommentService } from "./service.js";

export interface CommentController {
  listComments: (req: Request, res: Response) => Promise<void>;
  createComment: (req: Request, res: Response) => Promise<void>;
  deleteComment: (req: Request, res: Response) => Promise<void>;
}

export function createCommentController(service: CommentService): CommentController {
  return {
    async listComments(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      const query = res.locals.input?.query as CursorQuery;
      const result = await service.listComments({
        viewerId,
        postId: params.id,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },

    async createComment(req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      const body = res.locals.input?.body as CreateCommentInput;
      const idempotencyKey = readIdempotencyKeyHeader(req);
      const result = await service.createComment(viewerId, params.id, body, idempotencyKey);
      res.status(result.status).json(result.body);
    },

    async deleteComment(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      await service.deleteComment(viewerId, params.id);
      res.status(204).send();
    },
  };
}
