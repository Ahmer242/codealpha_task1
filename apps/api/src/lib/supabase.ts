import { createClient } from "@supabase/supabase-js";

export function createSupabaseAdmin(supabaseUrl: string, secretKey: string) {
  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export type SupabaseAdminClient = ReturnType<typeof createSupabaseAdmin>;

export function buildPublicMediaUrl(supabaseUrl: string, mediaPath: string | null): string | null {
  if (!mediaPath) {
    return null;
  }
  const baseUrl = supabaseUrl.replace(/\/+$/, "");
  const cleanPath = mediaPath.replace(/^\/+/, "");
  return `${baseUrl}/storage/v1/object/public/media/${cleanPath}`;
}
