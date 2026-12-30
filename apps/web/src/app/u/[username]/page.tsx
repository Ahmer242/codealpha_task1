"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import type { PostDto, PublicProfileDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { ProfileHeader } from "@/components/profile-header";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { PostCard } from "@/features/posts/post-card";
import { ApiClientError, apiRequest, apiRequestPaginated } from "@/lib/api-client";
import { dedupeById } from "@/lib/cache-sync";

export default function UserProfilePage() {
  const params = useParams<{ username: string }>();
  const username = params.username;
  const meQuery = useMeQuery();

  const profileQuery = useQuery({
    queryKey: ["profile", username],
    queryFn: () => apiRequest<PublicProfileDto>(`/users/${encodeURIComponent(username)}`),
    enabled: Boolean(username),
    retry: (count, err) => !(err instanceof ApiClientError && err.status === 404) && count < 1,
  });

  const postsQuery = useInfiniteQuery({
    queryKey: ["user-posts", username],
    queryFn: ({ pageParam }) => {
      const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : "";
      return apiRequestPaginated<PostDto>(`/users/${encodeURIComponent(username)}/posts${qs}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(profileQuery.data),
  });

  const posts = dedupeById(postsQuery.data?.pages.flatMap((page) => page.data) ?? []);

  return (
    <AppShell profile={meQuery.data ?? null}>
      {profileQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-6">
          <Skeleton className="h-24 w-24 rounded-full" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : profileQuery.isError ? (
        profileQuery.error instanceof ApiClientError && profileQuery.error.status === 404 ? (
          <EmptyState
            title="This page isn't available."
            description="The account may not exist or isn't visible to you."
          />
        ) : (
          <div className="p-4">
            <ErrorState
              message={
                profileQuery.error instanceof Error
                  ? profileQuery.error.message
                  : "Couldn't load profile."
              }
              offline={
                profileQuery.error instanceof ApiClientError &&
                profileQuery.error.code === "OFFLINE"
              }
              onRetry={() => {
                void profileQuery.refetch();
              }}
            />
          </div>
        )
      ) : profileQuery.data ? (
        <>
          <ProfileHeader profile={profileQuery.data} />
          {postsQuery.isLoading ? (
            <div className="flex flex-col gap-4 p-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : postsQuery.isError ? (
            <div className="p-4">
              <ErrorState
                message="Couldn't load posts."
                onRetry={() => {
                  void postsQuery.refetch();
                }}
              />
            </div>
          ) : posts.length === 0 ? (
            <EmptyState title="No posts yet" />
          ) : (
            <div>
              {posts.map((post) => (
                <PostCard key={post.id} post={post} viewerId={meQuery.data?.id} />
              ))}
              {postsQuery.hasNextPage ? (
                <div className="flex justify-center py-4">
                  <Button
                    variant="secondary"
                    loading={postsQuery.isFetchingNextPage}
                    onClick={() => {
                      void postsQuery.fetchNextPage();
                    }}
                  >
                    Load more
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </AppShell>
  );
}
