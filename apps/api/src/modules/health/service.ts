import {
  AppError,
  ERROR_CODES,
  type HealthLiveResponse,
  type HealthReadyResponse,
} from "@circle/shared";
import type { HealthRepository } from "./repository.js";

export interface HealthService {
  getLive: () => HealthLiveResponse;
  getReady: () => Promise<HealthReadyResponse>;
}

export function createHealthService(repository: HealthRepository, gitSha: string): HealthService {
  return {
    getLive() {
      return { status: "ok" };
    },
    async getReady() {
      try {
        await repository.ping();
        return { status: "ready", gitSha };
      } catch (error) {
        throw new AppError(503, ERROR_CODES.UNAVAILABLE, "Database is not reachable", [], {
          cause: error,
        });
      }
    },
  };
}
