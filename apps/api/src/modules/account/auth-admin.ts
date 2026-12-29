import type { SupabaseAdminClient } from "../../lib/supabase.js";

export interface AccountAuthAdmin {
  deleteUser: (userId: string) => Promise<void>;
}

export function createSupabaseAuthAdmin(supabase: SupabaseAdminClient): AccountAuthAdmin {
  return {
    async deleteUser(userId: string) {
      const { error } = await supabase.auth.admin.deleteUser(userId);
      if (error && !/not\s*found/i.test(error.message)) {
        throw new Error(`Failed to delete Supabase auth user: ${error.message}`);
      }
    },
  };
}
