import { runMaintenanceJobs } from "../jobs/maintenance.js";
import { loadDotenvIfPresent, parseApiEnv } from "../lib/env.js";
import { createLogger } from "../lib/logger.js";
import { createPrismaClient } from "../lib/prisma.js";
import { createSupabaseAdmin } from "../lib/supabase.js";
import { createSupabaseAuthAdmin } from "../modules/account/auth-admin.js";
import { createAccountRepository } from "../modules/account/repository.js";
import { createAccountService } from "../modules/account/service.js";
import { createSupabaseMediaStorage } from "../modules/media/repository.js";

async function main(): Promise<void> {
  loadDotenvIfPresent();
  const env = parseApiEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL);
  const prisma = createPrismaClient(env.DATABASE_URL);
  const supabase = createSupabaseAdmin(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  const mediaStorage = createSupabaseMediaStorage(supabase);
  const authAdmin = createSupabaseAuthAdmin(supabase);
  const accountRepository = createAccountRepository(prisma);
  const accountService = createAccountService(
    accountRepository,
    mediaStorage,
    authAdmin,
    env.SUPABASE_URL,
  );

  try {
    const summary = await runMaintenanceJobs({
      prisma,
      mediaStorage,
      accountService,
      logger,
    });
    if (summary.failedDeletions > 0) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
