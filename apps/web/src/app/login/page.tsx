"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { TurnstileField } from "@/components/ui/turnstile";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import type { OwnProfileDto } from "@circle/shared";

const loginSchema = z.strictObject({
  email: z.email({ error: "Enter a valid email address" }),
  password: z.string().min(1, { error: "Password is required" }),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const turnstileConfigured = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginValues) {
    if (turnstileConfigured && !captchaToken) {
      setServerError("Please complete the verification check.");
      return;
    }
    setServerError(null);
    try {
      const supabase = getBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
        options: captchaToken ? { captchaToken } : undefined,
      });

      if (error) {
        setCaptchaReset((c) => c + 1);
        setServerError("Invalid email or password, or your email is not verified yet.");
        return;
      }

      const me = await apiRequest<OwnProfileDto | null>("/me");
      router.replace(me ? "/home" : "/onboarding");
      router.refresh();
    } catch (err) {
      setCaptchaReset((c) => c + 1);
      if (err instanceof ApiClientError) {
        if (err.code === "OFFLINE") {
          setServerError(
            "Could not reach the API server. Make sure the API is running and try again.",
          );
          return;
        }
        setServerError(err.message);
        return;
      }
      setServerError("Unable to sign in right now. Please try again.");
    }
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-4 py-10"
    >
      <div className="rounded-2xl border border-border bg-surface p-6">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Sign in</h1>
        <p className="mt-1 text-[15px] leading-5 text-text-muted">Welcome back to Circle.</p>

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
            autoComplete="current-password"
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
            action="login"
            onTokenChange={setCaptchaToken}
            resetCounter={captchaReset}
          />

          {serverError ? (
            <p role="alert" className="text-[14px] leading-5 text-danger">
              {serverError}
            </p>
          ) : null}

          <Button type="submit" loading={isSubmitting} className="w-full">
            Sign in
          </Button>
        </form>

        <div className="mt-5 flex flex-col gap-2 text-[14px] leading-5 text-text-muted">
          <Link href="/forgot-password" className="text-primary hover:underline">
            Forgot your password?
          </Link>
          <p>
            New to Circle?{" "}
            <Link href="/signup" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
