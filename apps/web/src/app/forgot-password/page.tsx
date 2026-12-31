"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { TurnstileField } from "@/components/ui/turnstile";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

const forgotSchema = z.strictObject({
  email: z.email({ error: "Enter a valid email address" }),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const turnstileConfigured = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
  });

  async function onSubmit(values: ForgotValues) {
    if (turnstileConfigured && !captchaToken) {
      setServerError("Please complete the verification check.");
      return;
    }
    setServerError(null);
    const supabase = getBrowserSupabaseClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ?? window.location.origin;

    await supabase.auth.resetPasswordForEmail(values.email.trim(), {
      redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
      ...(captchaToken ? { captchaToken } : {}),
    });

    setCaptchaReset((c) => c + 1);
    setSent(true);
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-4 py-10"
    >
      <div className="rounded-2xl border border-border bg-surface p-6">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          Reset password
        </h1>
        {sent ? (
          <div className="mt-4 flex flex-col gap-3">
            <p className="text-[17px] leading-[26px] text-text">
              If an account matches that email, we&apos;ve sent a password reset link.
            </p>
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              void handleSubmit(onSubmit)(e);
            }}
            noValidate
            className="mt-6 flex flex-col gap-4"
          >
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              error={errors.email?.message}
              {...register("email")}
            />
            <TurnstileField
              action="forgot_password"
              onTokenChange={setCaptchaToken}
              resetCounter={captchaReset}
            />
            {serverError ? (
              <p role="alert" className="text-[14px] leading-5 text-danger">
                {serverError}
              </p>
            ) : null}
            <Button type="submit" loading={isSubmitting} className="w-full">
              Send reset link
            </Button>
            <Link href="/login" className="text-[14px] leading-5 text-primary hover:underline">
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </main>
  );
}
