"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/providers";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import {
  restoreQuerySnapshot,
  snapshotQueries,
  updateFollowInCaches,
  type QuerySnapshot,
} from "@/lib/cache-sync";

export interface FollowButtonProps {
  userId: string;
  username: string;
  isFollowing: boolean;
  compact?: boolean;
  onFollowChanged?: (isFollowing: boolean) => void;
}

export function FollowButton({
  userId,
  username,
  isFollowing,
  compact = false,
  onFollowChanged,
}: FollowButtonProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const mutation = useMutation<void, unknown, boolean, { snapshot: QuerySnapshot }>({
    mutationFn: async (shouldFollow) => {
      await apiRequest(`/users/${encodeURIComponent(userId)}/follow`, {
        method: shouldFollow ? "PUT" : "DELETE",
      });
    },
    onMutate: async (shouldFollow) => {
      const keys = [
        ["profile", username],
        ["me"],
        ["suggestions"],
        ["followers"],
        ["following"],
        ["user-search"],
      ];
      await Promise.all(keys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshot = snapshotQueries(queryClient, keys);

      updateFollowInCaches(queryClient, {
        targetUserId: userId,
        targetUsername: username,
        nextIsFollowing: shouldFollow,
        delta: shouldFollow ? 1 : -1,
      });
      onFollowChanged?.(shouldFollow);

      return { snapshot };
    },
    onError: (err, shouldFollow, context) => {
      if (context) {
        restoreQuerySnapshot(queryClient, context.snapshot);
      }
      onFollowChanged?.(isFollowing);
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't update follow status.",
        variant: "danger",
        onRetry: () => {
          mutation.mutate(shouldFollow);
        },
      });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["feed", "following"] });
      await queryClient.invalidateQueries({ queryKey: ["profile", username] });
    },
  });

  const sizeClasses = compact ? "px-3.5 py-1.5 text-[14px]" : "px-4 py-2 text-[15px]";

  return (
    <button
      type="button"
      aria-pressed={isFollowing}
      disabled={mutation.isPending}
      onClick={() => {
        mutation.mutate(!isFollowing);
      }}
      className={`group/follow inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full leading-5 font-semibold transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${sizeClasses} ${
        isFollowing
          ? "border border-control-border bg-surface text-text hover:border-danger hover:text-danger focus-visible:border-danger focus-visible:text-danger"
          : "bg-primary text-on-primary hover:opacity-90"
      }`}
    >
      {isFollowing ? (
        <>
          <span className="group-hover/follow:hidden group-focus-visible/follow:hidden">
            Following
          </span>
          <span className="hidden group-hover/follow:inline group-focus-visible/follow:inline">
            Unfollow
          </span>
        </>
      ) : (
        <span>Follow</span>
      )}
    </button>
  );
}
