import type { Request, Response } from "express";
import type { HealthService } from "./service.js";

export interface HealthController {
  live: (req: Request, res: Response) => void;
  ready: (req: Request, res: Response) => Promise<void>;
}

export function createHealthController(service: HealthService): HealthController {
  return {
    live(_req: Request, res: Response) {
      res.status(200).json(service.getLive());
    },
    async ready(_req: Request, res: Response) {
      const payload = await service.getReady();
      res.status(200).json(payload);
    },
  };
}
