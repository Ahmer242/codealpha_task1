import type { PrismaClient } from "../../generated/prisma/client.js";

export interface HealthRepository {
  ping: () => Promise<void>;
}

export function createHealthRepository(prisma: PrismaClient): HealthRepository {
  return {
    async ping() {
      await prisma.$queryRaw`SELECT 1`;
    },
  };
}
