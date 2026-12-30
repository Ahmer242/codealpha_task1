import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import type { OwnProfileDto, PostDto, PublicProfileDto, UserSummaryDto } from "@circle/shared";
import type { PaginatedResult } from "./api-client";

export interface QuerySnapshot {
  entries: Array<[QueryKey, unknown]>;
}

export function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
}

export function snapshotQueries(queryClient: QueryClient, keys: QueryKey[]): QuerySnapshot {
  const entries: Array<[QueryKey, unknown]> = [];
  for (const key of keys) {
    for (const [exactKey, data] of queryClient.getQueriesData({ queryKey: key })) {
      entries.push([exactKey, data]);
    }
  }
  return { entries };
}

export function restoreQuerySnapshot(queryClient: QueryClient, snapshot: QuerySnapshot): void {
  for (const [key, data] of snapshot.entries) {
    queryClient.setQueryData(key, data);
  }
}

export function updatePostLikeInCaches(
  queryClient: QueryClient,
  postId: string,
  liked: boolean,
  likesCount: number,
): void {
  queryClient.setQueryData<PostDto | undefined>(["post", postId], (old) =>
    old ? { ...old, viewerLiked: liked, likesCount } : old,
  );

  for (const keyPrefix of [["feed"], ["user-posts"]] as const) {
    queryClient.setQueriesData<InfiniteData<PaginatedResult<PostDto>>>(
      { queryKey: keyPrefix },
      (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: page.data.map((post) =>
              post.id === postId ? { ...post, viewerLiked: liked, likesCount } : post,
            ),
          })),
        };
      },
    );
  }
}

export function updateFollowInCaches(
  queryClient: QueryClient,
  params: {
    targetUserId: string;
    targetUsername: string;
    nextIsFollowing: boolean;
    delta: 1 | -1;
  },
): void {
  const { targetUserId, targetUsername, nextIsFollowing, delta } = params;

  queryClient.setQueryData<PublicProfileDto | undefined>(["profile", targetUsername], (old) =>
    old
      ? {
          ...old,
          isFollowing: nextIsFollowing,
          followersCount: Math.max(0, old.followersCount + delta),
        }
      : old,
  );

  queryClient.setQueryData<OwnProfileDto | null | undefined>(["me"], (old) =>
    old
      ? {
          ...old,
          followingCount: Math.max(0, old.followingCount + delta),
        }
      : old,
  );

  queryClient.setQueryData<UserSummaryDto[] | undefined>(["suggestions"], (old) =>
    old
      ? old.map((user) =>
          user.id === targetUserId
            ? {
                ...user,
                isFollowing: nextIsFollowing,
                followersCount: Math.max(0, user.followersCount + delta),
              }
            : user,
        )
      : old,
  );

  for (const keyPrefix of [["followers"], ["following"], ["user-search"]] as const) {
    queryClient.setQueriesData<InfiniteData<PaginatedResult<UserSummaryDto>>>(
      { queryKey: keyPrefix },
      (old) => {
        if (!old) {
          return old;
        }
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: page.data.map((user) =>
              user.id === targetUserId
                ? {
                    ...user,
                    isFollowing: nextIsFollowing,
                    followersCount: Math.max(0, user.followersCount + delta),
                  }
                : user,
            ),
          })),
        };
      },
    );
  }
}
