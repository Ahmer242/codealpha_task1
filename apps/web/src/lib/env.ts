import { z } from "zod";

const webEnvSchema = z.strictObject({
  NEXT_PUBLIC_SUPABASE_URL: z.url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required"),
  NEXT_PUBLIC_API_URL: z.url("NEXT_PUBLIC_API_URL must be a valid URL"),
  NEXT_PUBLIC_SITE_URL: z.url("NEXT_PUBLIC_SITE_URL must be a valid URL"),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional(),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

export function isProductionDeploy(raw: Record<string, string | undefined>): boolean {
  return raw.CIRCLE_ENV === "production" || raw.VERCEL_ENV === "production";
}

export function assertWebBuildEnv(raw: Record<string, string | undefined>): void {
  if (isProductionDeploy(raw)) {
    const parsed = parseWebEnv(raw);
    if (!parsed.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) {
      throw new Error("NEXT_PUBLIC_TURNSTILE_SITE_KEY is required when building for production");
    }
  }
}

export function parseWebEnv(raw: Record<string, string | undefined>): WebEnv {
  const result = webEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: raw.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: raw.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_API_URL: raw.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_SITE_URL: raw.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: raw.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  });

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid web environment configuration: ${issues}`);
  }

  if (isProductionDeploy(raw) && !result.data.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) {
    throw new Error(
      "Invalid web environment configuration: NEXT_PUBLIC_TURNSTILE_SITE_KEY is required in production",
    );
  }

  return result.data;
}
