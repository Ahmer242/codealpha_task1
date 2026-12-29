"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  LIMITS,
  type OwnProfileDto,
  type SignedUploadDto,
} from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/field";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { ApiClientError, apiRequest, uploadFileToSignedUrl } from "@/lib/api-client";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

const settingsProfileSchema = z.strictObject({
  displayName: z
    .string()
    .trim()
    .min(LIMITS.DISPLAY_NAME_MIN, { error: "Display name is required" })
    .max(LIMITS.DISPLAY_NAME_MAX, {
      error: `Display name must be at most ${String(LIMITS.DISPLAY_NAME_MAX)} characters`,
    }),
  bio: z
    .string()
    .trim()
    .max(LIMITS.BIO_MAX, { error: `Bio must be at most ${String(LIMITS.BIO_MAX)} characters` }),
});

type SettingsProfileValues = z.infer<typeof settingsProfileSchema>;

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const meQuery = useMeQuery();
  const [avatarBusy, setAvatarBusy] = useState(false);

  const {
    register,
    control,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SettingsProfileValues>({
    resolver: zodResolver(settingsProfileSchema),
    defaultValues: {
      displayName: "",
      bio: "",
    },
  });

  useEffect(() => {
    if (meQuery.data === null) {
      router.replace("/onboarding");
      return;
    }
    if (meQuery.data) {
      reset({
        displayName: meQuery.data.displayName,
        bio: meQuery.data.bio,
      });
    }
  }, [meQuery.data, reset, router]);

  async function onSaveProfile(values: SettingsProfileValues) {
    try {
      const updated = await apiRequest<OwnProfileDto>("/me", {
        method: "PATCH",
        body: {
          displayName: values.displayName,
          bio: values.bio,
        },
      });
      queryClient.setQueryData(["me"], updated);
      await queryClient.invalidateQueries({ queryKey: ["profile", updated.username] });
      showToast({ message: "Profile updated.", variant: "success" });
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't save profile.",
        variant: "danger",
      });
    }
  }

  async function handleAvatarUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])
    ) {
      showToast({ message: "Choose a JPEG, PNG, or WebP image.", variant: "danger" });
      return;
    }
    if (file.size > LIMITS.UPLOAD_MAX_BYTES) {
      showToast({ message: "Image must be 5 MB or smaller.", variant: "danger" });
      return;
    }

    setAvatarBusy(true);
    try {
      const signed = await apiRequest<SignedUploadDto>("/uploads", {
        method: "POST",
        body: { contentType: file.type, size: file.size, purpose: "avatar" },
      });
      await uploadFileToSignedUrl(signed.signedUrl, file);
      const updated = await apiRequest<OwnProfileDto>("/me", {
        method: "PATCH",
        body: { avatarUploadPath: signed.uploadPath },
      });
      queryClient.setQueryData(["me"], updated);
      await queryClient.invalidateQueries({ queryKey: ["profile", updated.username] });
      showToast({ message: "Avatar updated.", variant: "success" });
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't update avatar.",
        variant: "danger",
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarBusy(true);
    try {
      const updated = await apiRequest<OwnProfileDto>("/me", {
        method: "PATCH",
        body: { avatarUploadPath: null },
      });
      queryClient.setQueryData(["me"], updated);
      await queryClient.invalidateQueries({ queryKey: ["profile", updated.username] });
      showToast({ message: "Avatar removed.", variant: "success" });
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't remove avatar.",
        variant: "danger",
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  const displayNameLen = (useWatch({ control, name: "displayName" }) ?? "").length;
  const bioLen = (useWatch({ control, name: "bio" }) ?? "").length;

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="border-b border-border px-4 py-4">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Settings</h1>
      </div>

      {meQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-4">
          <Skeleton className="h-24 w-24 rounded-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : meQuery.isError ? (
        <div className="p-4">
          <ErrorState
            message={
              meQuery.error instanceof Error ? meQuery.error.message : "Couldn't load settings."
            }
            onRetry={() => {
              void meQuery.refetch();
            }}
          />
        </div>
      ) : meQuery.data ? (
        <div className="mx-auto flex max-w-[400px] flex-col gap-8 px-4 py-6">
          <section aria-label="Profile settings" className="flex flex-col gap-4">
            <h2 className="font-heading text-[22px] leading-7 font-semibold text-text">Profile</h2>
            <div className="flex items-center gap-4">
              <Avatar src={meQuery.data.avatarUrl} name={meQuery.data.displayName} size={96} />
              <div className="flex flex-wrap gap-2">
                <label
                  htmlFor="settings-avatar-upload"
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-control-border bg-surface px-4 py-2 text-[15px] leading-5 font-semibold text-text hover:bg-bg"
                >
                  {avatarBusy ? "Uploading..." : "Change photo"}
                </label>
                <input
                  id="settings-avatar-upload"
                  type="file"
                  disabled={avatarBusy}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    void handleAvatarUpload(e);
                  }}
                  className="sr-only"
                />
                {meQuery.data.avatarUrl ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={avatarBusy}
                    onClick={() => {
                      void handleRemoveAvatar();
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                void handleSubmit(onSaveProfile)(e);
              }}
              noValidate
              className="flex flex-col gap-4"
            >
              <TextField
                label="Display name"
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                currentLength={displayNameLen}
                error={errors.displayName?.message}
                {...register("displayName")}
              />
              <TextArea
                label="Bio"
                rows={3}
                maxLength={LIMITS.BIO_MAX}
                currentLength={bioLen}
                error={errors.bio?.message}
                {...register("bio")}
              />
              <Button type="submit" loading={isSubmitting}>
                Save changes
              </Button>
            </form>
          </section>

          <section
            aria-label="Appearance"
            className="flex flex-col gap-3 border-t border-border pt-6"
          >
            <h2 className="font-heading text-[22px] leading-7 font-semibold text-text">
              Appearance
            </h2>
            <ThemeToggle />
          </section>

          <section aria-label="Session" className="flex flex-col gap-3 border-t border-border pt-6">
            <h2 className="font-heading text-[22px] leading-7 font-semibold text-text">Account</h2>
            <p className="text-[14px] leading-5 text-text-muted">
              Blocked users, data export, and account deletion will be enabled in Phase 6.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                const supabase = getBrowserSupabaseClient();
                void supabase.auth.signOut().then(() => {
                  router.replace("/login");
                  router.refresh();
                });
              }}
            >
              Sign out
            </Button>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
