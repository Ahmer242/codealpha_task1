"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  LIMITS,
  onboardingInputSchema,
  type OwnProfileDto,
  type SignedUploadDto,
  type UsernameAvailabilityDto,
} from "@circle/shared";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/field";
import { useMeQuery } from "@/features/auth/use-me";
import { ApiClientError, apiRequest, uploadFileToSignedUrl } from "@/lib/api-client";

const onboardingFormSchema = onboardingInputSchema
  .omit({
    ageConfirmed: true,
    termsAccepted: true,
  })
  .extend({
    ageAndTerms: z.literal(true, {
      error: "Confirm you are at least 13 and accept the Terms and Privacy Policy",
    }),
  });

type OnboardingFormValues = z.input<typeof onboardingFormSchema>;

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const meQuery = useMeQuery();

  const [debouncedUsername, setDebouncedUsername] = useState("");

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [createdProfile, setCreatedProfile] = useState<OwnProfileDto | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingFormSchema),
    defaultValues: {
      username: "",
      displayName: "",
      bio: "",
    },
  });

  const watchedUsername = (useWatch({ control, name: "username" }) ?? "").trim().toLowerCase();
  const watchedDisplayName = useWatch({ control, name: "displayName" }) ?? "";
  const watchedBio = useWatch({ control, name: "bio" }) ?? "";
  const isUsernameFormatValid = /^[a-z0-9_]{3,30}$/.test(watchedUsername);

  useEffect(() => {
    if (meQuery.data && !createdProfile) {
      router.replace("/home");
    }
  }, [meQuery.data, createdProfile, router]);

  useEffect(() => {
    if (!isUsernameFormatValid) {
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedUsername(watchedUsername);
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isUsernameFormatValid, watchedUsername]);

  const availabilityQuery = useQuery({
    queryKey: ["username-availability", debouncedUsername],
    queryFn: ({ signal }) =>
      apiRequest<UsernameAvailabilityDto>(
        `/usernames/${encodeURIComponent(debouncedUsername)}/availability`,
        { signal },
      ),
    enabled: isUsernameFormatValid && debouncedUsername === watchedUsername,
  });

  useEffect(() => {
    return () => {
      if (avatarPreview) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    setAvatarError(null);
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])
    ) {
      setAvatarError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > LIMITS.UPLOAD_MAX_BYTES) {
      setAvatarError("Image must be 5 MB or smaller.");
      return;
    }
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function uploadAndAttachAvatar(file: File): Promise<boolean> {
    setUploadingAvatar(true);
    setAvatarError(null);
    try {
      const signed = await apiRequest<SignedUploadDto>("/uploads", {
        method: "POST",
        body: {
          contentType: file.type,
          size: file.size,
          purpose: "avatar",
        },
      });
      await uploadFileToSignedUrl(signed.signedUrl, file);
      const updated = await apiRequest<OwnProfileDto>("/me", {
        method: "PATCH",
        body: { avatarUploadPath: signed.uploadPath },
      });
      queryClient.setQueryData(["me"], updated);
      return true;
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Avatar upload failed. Your profile was saved—you can retry or continue.";
      setAvatarError(msg);
      return false;
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function onSubmit(values: OnboardingFormValues) {
    setSubmitError(null);
    try {
      const profile = await apiRequest<OwnProfileDto>("/me/onboarding", {
        method: "POST",
        body: {
          username: values.username,
          displayName: values.displayName,
          bio: values.bio ?? "",
          ageConfirmed: values.ageAndTerms,
          termsAccepted: values.ageAndTerms,
        },
      });
      queryClient.setQueryData(["me"], profile);
      setCreatedProfile(profile);

      if (avatarFile) {
        const uploaded = await uploadAndAttachAvatar(avatarFile);
        if (!uploaded) {
          return;
        }
      }

      router.replace("/home");
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : "Couldn't complete onboarding. Please try again.",
      );
    }
  }

  if (createdProfile) {
    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-4 py-10"
      >
        <div className="rounded-2xl border border-border bg-surface p-6">
          <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
            Profile created
          </h1>
          <p className="mt-2 text-[15px] leading-5 text-text-muted">
            Your profile @{createdProfile.username} is ready, but uploading your avatar failed.
          </p>
          {avatarError ? (
            <p role="alert" className="mt-3 text-[14px] leading-5 text-danger">
              {avatarError}
            </p>
          ) : null}
          <div className="mt-6 flex flex-col gap-3">
            {avatarFile ? (
              <Button
                variant="primary"
                loading={uploadingAvatar}
                onClick={() => {
                  void uploadAndAttachAvatar(avatarFile).then((ok) => {
                    if (ok) {
                      router.replace("/home");
                      router.refresh();
                    }
                  });
                }}
              >
                Retry avatar upload
              </Button>
            ) : null}
            <Button
              variant="secondary"
              disabled={uploadingAvatar}
              onClick={() => {
                router.replace("/home");
                router.refresh();
              }}
            >
              Continue without avatar
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const availabilityHelper =
    isUsernameFormatValid && (debouncedUsername !== watchedUsername || availabilityQuery.isLoading)
      ? "Checking availability..."
      : isUsernameFormatValid && debouncedUsername === watchedUsername && availabilityQuery.data
        ? availabilityQuery.data.available
          ? `@${watchedUsername} is available.`
          : availabilityQuery.data.reason === "reserved"
            ? "This username is reserved."
            : "This username is already taken."
        : "3–30 characters: lowercase letters, numbers, underscores.";

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-4 py-10"
    >
      <div className="rounded-2xl border border-border bg-surface p-6">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          Set up your profile
        </h1>
        <p className="mt-1 text-[15px] leading-5 text-text-muted">
          Choose how people see you on Circle.
        </p>

        <form
          onSubmit={(e) => {
            void handleSubmit(onSubmit)(e);
          }}
          noValidate
          className="mt-6 flex flex-col gap-4"
        >
          <div className="flex items-center gap-4">
            <Avatar src={avatarPreview} name={watchedDisplayName || "Circle"} size={96} />
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="avatar-upload"
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-control-border bg-surface px-4 py-2 text-[15px] leading-5 font-semibold text-text hover:bg-bg"
              >
                {avatarFile ? "Change photo" : "Add photo (optional)"}
              </label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                className="sr-only"
              />
              {avatarError ? (
                <p role="alert" className="text-[14px] leading-5 text-danger">
                  {avatarError}
                </p>
              ) : null}
            </div>
          </div>

          <TextField
            label="Username"
            placeholder="sara_khan"
            autoComplete="username"
            maxLength={LIMITS.USERNAME_MAX}
            currentLength={watchedUsername.length}
            helper={availabilityHelper}
            error={errors.username?.message}
            {...register("username")}
          />

          <TextField
            label="Display name"
            placeholder="Sara Khan"
            autoComplete="name"
            maxLength={LIMITS.DISPLAY_NAME_MAX}
            currentLength={watchedDisplayName.length}
            error={errors.displayName?.message}
            {...register("displayName")}
          />

          <TextArea
            label="Bio (optional)"
            rows={3}
            maxLength={LIMITS.BIO_MAX}
            currentLength={watchedBio.length}
            error={errors.bio?.message}
            {...register("bio")}
          />

          <div className="flex flex-col gap-1">
            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[14px] leading-5 text-text">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-primary"
                {...register("ageAndTerms")}
              />
              <span>
                I confirm I am at least 13 years old and agree to the{" "}
                <Link href="/terms" className="text-primary underline">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="text-primary underline">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            {errors.ageAndTerms?.message ? (
              <p role="alert" className="text-[14px] leading-5 text-danger">
                {errors.ageAndTerms.message}
              </p>
            ) : null}
          </div>

          {submitError ? (
            <p role="alert" className="text-[14px] leading-5 text-danger">
              {submitError}
            </p>
          ) : null}

          <Button type="submit" loading={isSubmitting} className="w-full">
            Complete setup
          </Button>
        </form>
      </div>
    </main>
  );
}
