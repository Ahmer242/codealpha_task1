"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { AccountExportDto, DeleteAccountResponseDto, OwnProfileDto } from "@circle/shared";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { TurnstileField } from "@/components/ui/turnstile";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export function AccountSafetySection({ profile }: { profile: OwnProfileDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [step, setStep] = useState<"reauth" | "confirm">("reauth");
  const [password, setPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [resetTurnstile, setResetTurnstile] = useState(0);
  const [confirmUsername, setConfirmUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const turnstileConfigured = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim());

  async function handleExport() {
    setExporting(true);
    try {
      const data = await apiRequest<AccountExportDto>("/me/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `circle-export-${profile.username}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      showToast({ message: "Your data export is ready.", variant: "success" });
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't export your data.",
        variant: "danger",
      });
    } finally {
      setExporting(false);
    }
  }

  function openDeleteFlow() {
    setStep("reauth");
    setPassword("");
    setConfirmUsername("");
    setError(null);
    setResetTurnstile((c) => c + 1);
    setDeleteOpen(true);
  }

  async function handleReauthSubmit(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setError("Enter your current password.");
      return;
    }
    if (turnstileConfigured && !turnstileToken) {
      setError("Please complete the verification check.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const supabase = getBrowserSupabaseClient();
      const { data: userRes, error: userErr } = await supabase.auth.getUser();
      const email = userRes.user?.email;
      if (userErr || !email) {
        setError("Couldn't verify your account session. Please sign in again.");
        return;
      }

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
        options: turnstileToken ? { captchaToken: turnstileToken } : undefined,
      });
      if (signInErr) {
        setError("Password verification failed. Check your password and try again.");
        setResetTurnstile((c) => c + 1);
        return;
      }

      setPassword("");
      setStep("confirm");
    } catch {
      setResetTurnstile((c) => c + 1);
      setError("Couldn't verify your password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete(event: FormEvent) {
    event.preventDefault();
    if (confirmUsername.trim().toLowerCase() !== profile.username) {
      setError(`Type "${profile.username}" to confirm.`);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await apiRequest<DeleteAccountResponseDto>("/me", {
        method: "DELETE",
        body: { confirmUsername: confirmUsername.trim() },
      });
      const supabase = getBrowserSupabaseClient();
      await supabase.auth.signOut();
      queryClient.clear();
      setDeleteOpen(false);
      showToast({ message: "Your account is being deleted.", variant: "info" });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Couldn't delete account. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section aria-label="Your data" className="flex flex-col gap-3 border-t border-border pt-6">
        <h2 className="font-heading text-[22px] leading-7 font-semibold text-text">Your data</h2>
        <p className="text-[15px] leading-5 text-text-muted">
          Download a JSON copy of your profile, posts, comments, likes, follows, blocks, and
          reports.
        </p>
        <div>
          <Button
            variant="secondary"
            loading={exporting}
            onClick={() => {
              void handleExport();
            }}
          >
            Download data (JSON)
          </Button>
        </div>
      </section>

      <section aria-label="Session" className="flex flex-col gap-3 border-t border-border pt-6">
        <h2 className="font-heading text-[22px] leading-7 font-semibold text-text">Session</h2>
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              const supabase = getBrowserSupabaseClient();
              void supabase.auth.signOut().then(() => {
                queryClient.clear();
                router.replace("/login");
                router.refresh();
              });
            }}
          >
            Sign out
          </Button>
        </div>
      </section>

      <section
        aria-label="Danger zone"
        className="flex flex-col gap-3 rounded-2xl border border-danger/50 p-4"
      >
        <h2 className="font-heading text-[22px] leading-7 font-semibold text-danger">
          Delete account
        </h2>
        <p className="text-[15px] leading-5 text-text-muted">
          Permanently remove your profile, posts, comments, uploaded media, and sign-in account.
          This cannot be undone.
        </p>
        <div>
          <Button variant="danger" onClick={openDeleteFlow}>
            Delete account
          </Button>
        </div>
      </section>

      <ModalDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={step === "reauth" ? "Re-enter your password" : "Confirm permanent deletion"}
        description={
          step === "reauth"
            ? "For security, confirm your password before deleting your account."
            : `Type @${profile.username} without the @ symbol to permanently delete your account.`
        }
      >
        {step === "reauth" ? (
          <form
            onSubmit={(e) => {
              void handleReauthSubmit(e);
            }}
            className="flex flex-col gap-4"
          >
            <TextField
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
            <TurnstileField
              action="reauth_delete"
              onTokenChange={setTurnstileToken}
              resetCounter={resetTurnstile}
            />
            {error ? (
              <p role="alert" className="text-[14px] leading-5 text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setDeleteOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={busy}>
                Continue
              </Button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              void handleConfirmDelete(e);
            }}
            className="flex flex-col gap-4"
          >
            <TextField
              label="Username"
              placeholder={profile.username}
              value={confirmUsername}
              onChange={(e) => {
                setConfirmUsername(e.target.value);
              }}
            />
            {error ? (
              <p role="alert" className="text-[14px] leading-5 text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setDeleteOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={busy}>
                Permanently delete
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>
    </>
  );
}
