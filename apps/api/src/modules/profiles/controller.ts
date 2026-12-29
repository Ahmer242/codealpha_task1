import type { Request, Response } from "express";
import {
  unauthenticatedError,
  type OnboardingInput,
  type UpdateProfileInput,
} from "@circle/shared";
import type { ProfileService } from "./service.js";

export interface ProfileController {
  getMe: (req: Request, res: Response) => Promise<void>;
  checkUsernameAvailability: (req: Request, res: Response) => Promise<void>;
  completeOnboarding: (req: Request, res: Response) => Promise<void>;
  updateMe: (req: Request, res: Response) => Promise<void>;
  getPublicProfile: (req: Request, res: Response) => Promise<void>;
}

export function createProfileController(service: ProfileService): ProfileController {
  return {
    async getMe(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const data = await service.getMe(userId);
      res.status(200).json({ data });
    },

    async checkUsernameAvailability(_req: Request, res: Response) {
      const params = res.locals.input?.params as { username: string };
      const data = await service.checkUsernameAvailability(params.username);
      res.status(200).json({ data });
    },

    async completeOnboarding(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const body = res.locals.input?.body as OnboardingInput;
      const data = await service.completeOnboarding(userId, body);
      res.status(201).json({ data });
    },

    async updateMe(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const body = res.locals.input?.body as UpdateProfileInput;
      const data = await service.updateMe(userId, body);
      res.status(200).json({ data });
    },

    async getPublicProfile(_req: Request, res: Response) {
      const userId = res.locals.auth?.userId;
      if (!userId) {
        throw unauthenticatedError();
      }
      const params = res.locals.input?.params as { username: string };
      const data = await service.getPublicProfile(userId, params.username);
      res.status(200).json({ data });
    },
  };
}
