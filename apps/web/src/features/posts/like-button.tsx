"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import type { LikeResultDto } from "@circle/shared";
import { useToast } from "@/components/providers";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import {
  restoreQuerySnapshot,
  snapshotQueries,
  updatePostLikeInCaches,
  type QuerySnapshot,
} from "@/lib/cache-sync";

export interface LikeButtonProps {
  postId: string;
  liked: boolean;
  likesCount: number;
  onSynced?: (result: LikeResultDto) => void;
}

export function LikeButton({ postId, liked, likesCount, onSynced }: LikeButtonProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const mutation = useMutation<LikeResultDto, unknown, boolean, { snapshot: QuerySnapshot }>({
    mutationFn: (shouldLike) =>
      apiRequest<LikeResultDto>(`/posts/${encodeURIComponent(postId)}/like`, {
        method: shouldLike ? "PUT" : "DELETE",
      }),
    onMutate: async (shouldLike) => {
      const keys = [["post", postId], ["feed"], ["user-posts"]];
      await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot = snapshotQueries(queryClient, keys);

      const nextCount = Math.max(0, likesCount + (shouldLike ? 1 : -1));
      updatePostLikeInCaches(queryClient, postId, shouldLike, nextCount);
      onSynced?.({ liked: shouldLike, likesCount: nextCount });

      return { snapshot };
    },
    onError: (err, shouldLike, context) => {
      if (context) {
        restoreQuerySnapshot(queryClient, context.snapshot);
      }
      onSynced?.({ liked, likesCount });
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't update like.",
        variant: "danger",
        onRetry: () => {
          mutation.mutate(shouldLike);
        },
      });
    },
    onSuccess: (result) => {
      updatePostLikeInCaches(queryClient, postId, result.liked, result.likesCount);
      onSynced?.(result);
    },
  });

  const actionLabel = liked
    ? `Unlike post (${String(likesCount)} likes)`
    : `Like post (${String(likesCount)} likes)`;

  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={actionLabel}
      disabled={mutation.isPending}
      onClick={() => {
        mutation.mutate(!liked);
      }}
      className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-full px-2 text-[14px] leading-5 transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
        liked ? "font-semibold text-like" : "text-text-muted hover:bg-bg hover:text-like"
      }`}
    >
      <Heart className={`h-5 w-5 ${liked ? "fill-current" : ""}`} aria-hidden="true" />
      <span>{likesCount}</span>
    </button>
  );
}
