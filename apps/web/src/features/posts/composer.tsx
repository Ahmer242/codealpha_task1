"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  LIMITS,
  type OwnProfileDto,
  type PostDto,
  type SignedUploadDto,
} from "@circle/shared";
import { useToast } from "@/components/providers";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { ApiClientError, apiRequest, uploadFileToSignedUrl } from "@/lib/api-client";

export interface PostComposerProps {
  profile: OwnProfileDto;
  onPublished?: (post: PostDto) => void;
}

export function PostComposer({ profile, onPublished }: PostComposerProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [content, setContent] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageAlt, setImageAlt] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Preserve one Idempotency-Key per draft attempt so retries do not create duplicate posts.
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  function resetDraft() {
    setContent("");
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview(null);
    setImageAlt("");
    setFieldError(null);
    idempotencyKeyRef.current = crypto.randomUUID();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFieldError(null);
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])
    ) {
      setFieldError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > LIMITS.UPLOAD_MAX_BYTES) {
      setFieldError("Image must be 5 MB or smaller.");
      return;
    }
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    idempotencyKeyRef.current = crypto.randomUUID();
  }

  function clearImage() {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview(null);
    setImageAlt("");
    idempotencyKeyRef.current = crypto.randomUUID();
  }

  async function publishPost() {
    const trimmed = content.trim();
    if (trimmed.length === 0 && !imageFile) {
      setFieldError("Write something or attach an image.");
      return;
    }
    if (trimmed.length > LIMITS.POST_CONTENT_MAX) {
      setFieldError(`Post must be at most ${String(LIMITS.POST_CONTENT_MAX)} characters.`);
      return;
    }
    if (imageAlt.trim().length > LIMITS.IMAGE_ALT_MAX) {
      setFieldError(`Alt text must be at most ${String(LIMITS.IMAGE_ALT_MAX)} characters.`);
      return;
    }

    setFieldError(null);
    setSubmitting(true);

    try {
      let uploadPath: string | undefined;
      if (imageFile) {
        const signed = await apiRequest<SignedUploadDto>("/uploads", {
          method: "POST",
          body: {
            contentType: imageFile.type,
            size: imageFile.size,
            purpose: "post",
          },
        });
        await uploadFileToSignedUrl(signed.signedUrl, imageFile);
        uploadPath = signed.uploadPath;
      }

      const created = await apiRequest<PostDto>("/posts", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKeyRef.current },
        body: {
          content: trimmed,
          ...(uploadPath ? { uploadPath } : {}),
          ...(uploadPath && imageAlt.trim() ? { imageAlt: imageAlt.trim() } : {}),
        },
      });

      resetDraft();
      onPublished?.(created);
      await queryClient.invalidateQueries({ queryKey: ["user-posts", profile.username] });
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      showToast({ message: "Published.", variant: "success" });
    } catch (err) {
      const msg =
        err instanceof ApiClientError && err.code === "OFFLINE"
          ? "You're offline. Reconnect to continue."
          : "Couldn't publish. Your draft is saved. Try again.";
      showToast({
        message: msg,
        variant: "danger",
        onRetry: () => {
          void publishPost();
        },
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void publishPost();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="border-b border-border px-3 py-4 sm:px-4"
      aria-label="Create a post"
    >
      <div className="flex gap-2.5 sm:gap-3">
        <div className="shrink-0">
          <Avatar src={profile.avatarUrl} name={profile.displayName} size={40} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <label htmlFor="post-composer-text" className="sr-only">
            What&apos;s on your mind?
          </label>
          <textarea
            id="post-composer-text"
            rows={3}
            maxLength={LIMITS.POST_CONTENT_MAX}
            placeholder="What's on your mind?"
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              idempotencyKeyRef.current = crypto.randomUUID();
            }}
            className="w-full resize-none rounded-lg border border-control-border bg-surface px-3 py-2 text-base text-text placeholder:text-text-muted"
          />

          {imagePreview ? (
            <div className="flex flex-col gap-2">
              <div className="relative overflow-hidden rounded-xl border border-border bg-bg">
                <Image
                  src={imagePreview}
                  alt={imageAlt || "Selected image preview"}
                  width={640}
                  height={480}
                  unoptimized
                  className="max-h-80 w-full object-contain"
                />
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={clearImage}
                  className="absolute top-2 right-2 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full bg-surface/90 text-text shadow-sm hover:bg-surface"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <TextField
                label="Alt text (optional)"
                placeholder="Describe this image for people using screen readers"
                maxLength={LIMITS.IMAGE_ALT_MAX}
                currentLength={imageAlt.length}
                value={imageAlt}
                onChange={(e) => {
                  setImageAlt(e.target.value);
                  idempotencyKeyRef.current = crypto.randomUUID();
                }}
              />
            </div>
          ) : null}

          {fieldError ? (
            <p role="alert" className="text-[14px] leading-5 text-danger">
              {fieldError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <label
                htmlFor="composer-image-input"
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-control-border px-2.5 text-[14px] leading-5 font-semibold text-text hover:bg-bg sm:px-3 sm:text-[15px]"
              >
                <ImagePlus className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Photo</span>
              </label>
              <input
                id="composer-image-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
              <span className="text-[13px] leading-5 text-text-muted sm:text-[14px]">
                {content.length}/{LIMITS.POST_CONTENT_MAX}
              </span>
            </div>

            <Button
              type="submit"
              size="sm"
              className="sm:px-5 sm:py-2.5 sm:text-[15px]"
              loading={submitting}
              disabled={content.trim().length === 0 && !imageFile}
            >
              Publish
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
