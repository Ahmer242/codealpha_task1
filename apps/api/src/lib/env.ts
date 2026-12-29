import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

export function loadDotenvIfPresent(): void {
  const cwdEnv = path.resolve(process.cwd(), ".env");
  const rootEnv = path.resolve(import.meta.dirname, "../../../../.env");

  if (fs.existsSync(cwdEnv)) {
    dotenv.config({ path: cwdEnv });
  }
  if (fs.existsSync(rootEnv)) {
    dotenv.config({ path: rootEnv });
  }
}

const apiEnvSchema = z.strictObject({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGINS: z
    .string()
    .min(1, "WEB_ORIGINS is required")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .refine((origins) => origins.length > 0, {
      error: "WEB_ORIGINS must include at least one origin",
    }),
  DATABASE_URL: z.url("DATABASE_URL must be a valid URL"),
  SUPABASE_URL: z.url("SUPABASE_URL must be a valid URL"),
  SUPABASE_SECRET_KEY: z.string().min(1, "SUPABASE_SECRET_KEY is required"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(15_000),
  RENDER_GIT_COMMIT: z.string().optional(),
  GIT_SHA: z.string().optional(),
});

export type ApiEnv = z.infer<typeof apiEnvSchema> & {
  RESOLVED_GIT_SHA: string;
};

export function parseApiEnv(raw: Record<string, string | undefined>): ApiEnv {
  const result = apiEnvSchema.safeParse({
    NODE_ENV: raw.NODE_ENV,
    PORT: raw.PORT,
    WEB_ORIGINS: raw.WEB_ORIGINS,
    DATABASE_URL: raw.DATABASE_URL,
    SUPABASE_URL: raw.SUPABASE_URL,
    SUPABASE_SECRET_KEY: raw.SUPABASE_SECRET_KEY,
    LOG_LEVEL: raw.LOG_LEVEL,
    TRUST_PROXY_HOPS: raw.TRUST_PROXY_HOPS,
    REQUEST_TIMEOUT_MS: raw.REQUEST_TIMEOUT_MS,
    RENDER_GIT_COMMIT: raw.RENDER_GIT_COMMIT,
    GIT_SHA: raw.GIT_SHA,
  });

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid API environment configuration: ${issues}`);
  }

  const resolvedSha =
    result.data.RENDER_GIT_COMMIT?.trim() || result.data.GIT_SHA?.trim() || "unknown";

  return {
    ...result.data,
    RESOLVED_GIT_SHA: resolvedSha,
  };
}
