"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { TurnstileField } from "@/components/ui/turnstile";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

const signupSchema = z.strictObject({
  email: z.email({ error: "Enter a valid email address" }),
  password: z.string().min(10, { error: "Password must be at least 10 characters" }),
});

type SignupValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const turnstileConfigured = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
  });

  async function onSubmit(values: SignupValues) {
    if (turnstileConfigured && !captchaToken) {
      setServerError("Please complete the verification check.");
      return;
    }
    setServerError(null);
    try {
      const supabase = getBrowserSupabaseClient();
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ?? window.location.origin;

      const { error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          emailRedirectTo: `${siteUrl}/auth/confirm?next=/onboarding`,
          ...(captchaToken ? { captchaToken } : {}),
        },
      });

      if (error) {
        setCaptchaReset((c) => c + 1);
        setServerError(
          "Couldn't complete sign-up right now. Please check your details and try again.",
        );
        return;
      }

      // Generic confirmation so registered emails cannot be enumerated.
      setSubmitted(true);
    } catch {
      setCaptchaReset((c) => c + 1);
      setServerError("Unable to create account right now. Please try again.");
    }
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-4 py-10"
    >
      <div className="rounded-2xl border border-border bg-surface p-6">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          Create account
        </h1>
        {submitted ? (
          <div className="mt-4 flex flex-col gap-3">
            <p className="text-[17px] leading-[26px] text-text">
              Check your email for a confirmation link. Once verified, you&apos;ll finish setting up
              your profile.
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

            <TextField
              label="Password"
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

            <TurnstileField
              action="signup"
              onTokenChange={setCaptchaToken}
              resetCounter={captchaReset}
            />

            {serverError ? (
              <p role="alert" className="text-[14px] leading-5 text-danger">
                {serverError}
              </p>
            ) : null}

            <Button type="submit" loading={isSubmitting} className="w-full">
              Sign up
            </Button>

            <p className="text-[14px] leading-5 text-text-muted">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
