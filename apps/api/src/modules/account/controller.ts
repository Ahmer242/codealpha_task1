import type { Request, Response } from "express";
import { unauthenticatedError, type DeleteAccountInput } from "@circle/shared";
import type { AccountService } from "./service.js";

export interface AccountController {
  exportMyData: (req: Request, res: Response) => Promise<void>;
  deleteAccount: (req: Request, res: Response) => Promise<void>;
}

export function createAccountController(service: AccountService): AccountController {
  return {
    async exportMyData(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const { filename, data } = await service.exportMyData(userId);
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.status(200).json({ data });
    },

    async deleteAccount(_req: Request, res: Response) {
      const auth = res.locals.auth;
      if (!auth) {
        throw unauthenticatedError();
      }
      const body = res.locals.input?.body as DeleteAccountInput;
      const data = await service.requestAccountDeletion({
        userId: auth.userId,
        amrAuthTime: auth.amrAuthTime,
        confirmUsername: body.confirmUsername,
      });
      res.status(202).json({ data });
    },
  };
}
