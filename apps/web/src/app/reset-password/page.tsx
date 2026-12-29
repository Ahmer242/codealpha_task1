"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

const resetSchema = z.strictObject({
  password: z.string().min(10, { error: "Password must be at least 10 characters" }),
});

type ResetValues = z.infer<typeof resetSchema>;

export default function ResetPasswordPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
  });

  async function onSubmit(values: ResetValues) {
    setServerError(null);
    const supabase = getBrowserSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      setServerError("Couldn't update password. Your reset link may have expired.");
      return;
    }
    router.replace("/home");
    router.refresh();
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-4 py-10"
    >
      <div className="rounded-2xl border border-border bg-surface p-6">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          Choose a new password
        </h1>
        <form
          onSubmit={(e) => {
            void handleSubmit(onSubmit)(e);
          }}
          noValidate
          className="mt-6 flex flex-col gap-4"
        >
          <TextField
            label="New password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            helper="At least 10 characters."
            error={errors.password?.message}
            trailingAction={
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => {
                  setShowPassword((v) => !v);
                }}
                className="flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-full text-text-muted hover:text-text"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            {...register("password")}
          />

          {serverError ? (
            <p role="alert" className="text-[14px] leading-5 text-danger">
              {serverError}
            </p>
          ) : null}

          <Button type="submit" loading={isSubmitting} className="w-full">
            Save password
          </Button>
        </form>
      </div>
    </main>
  );
}
