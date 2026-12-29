import type { Request, Response } from "express";
import { unauthenticatedError, type CreateReportInput, type CursorQuery } from "@circle/shared";
import type { ModerationService } from "./service.js";

export interface ModerationController {
  blockUser: (req: Request, res: Response) => Promise<void>;
  unblockUser: (req: Request, res: Response) => Promise<void>;
  listBlocks: (req: Request, res: Response) => Promise<void>;
  createReport: (req: Request, res: Response) => Promise<void>;
}

export function createModerationController(service: ModerationService): ModerationController {
  return {
    async blockUser(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      await service.blockUser(viewerId, params.id);
      res.status(204).send();
    },

    async unblockUser(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { id: string };
      await service.unblockUser(viewerId, params.id);
      res.status(204).send();
    },

    async listBlocks(_req: Request, res: Response) {
      const viewerId = res.locals.auth?.userId;
      if (!viewerId) {
        throw unauthenticatedError();
      }
      const query = res.locals.input?.query as CursorQuery;
      const result = await service.listBlocks({
        viewerId,
        cursor: query.cursor,
        limit: query.limit,
      });
      res.status(200).json(result);
    },

    async createReport(_req: Request, res: Response) {
      const reporterId = res.locals.auth?.userId;
      if (!reporterId) {
        throw unauthenticatedError();
      }
      const body = res.locals.input?.body as CreateReportInput;
      const result = await service.createReport(reporterId, body);
      res.status(result.status).json({ data: result.data });
    },
  };
}
