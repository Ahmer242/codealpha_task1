"use client";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { FeedScope, PostDto } from "@circle/shared";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { PostCard } from "@/features/posts/post-card";
import { ApiClientError, apiRequestPaginated } from "@/lib/api-client";
import { dedupeById } from "@/lib/cache-sync";

export interface FeedViewProps {
  scope: FeedScope;
  viewerId: string | undefined;
}

export function FeedView({ scope, viewerId }: FeedViewProps) {
  const queryClient = useQueryClient();
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const feedQuery = useInfiniteQuery({
    queryKey: ["feed", scope],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ scope });
      if (pageParam) {
        qs.set("cursor", pageParam);
      }
      return apiRequestPaginated<PostDto>(`/feed?${qs.toString()}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(viewerId),
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feedQuery;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchNextPage();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const posts = dedupeById(feedQuery.data?.pages.flatMap((page) => page.data) ?? []);

  if (feedQuery.isLoading) {
    return (
      <div className="flex flex-col gap-4 p-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  if (feedQuery.isError) {
    return (
      <div className="p-4">
        <ErrorState
          message={
            feedQuery.error instanceof Error ? feedQuery.error.message : "Couldn't load feed."
          }
          offline={feedQuery.error instanceof ApiClientError && feedQuery.error.code === "OFFLINE"}
          onRetry={() => {
            void feedQuery.refetch();
          }}
        />
      </div>
    );
  }

  if (posts.length === 0) {
    if (scope === "following") {
      return (
        <EmptyState
          title="Your feed is empty. Find people to follow."
          description="Follow creators in Explore or publish your first post above."
          action={
            <Link
              href="/explore"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 py-2.5 text-[15px] leading-5 font-semibold text-on-primary hover:opacity-90"
            >
              Explore
            </Link>
          }
        />
      );
    }
    return (
      <EmptyState
        title="No posts yet"
        description="Be the first to share something with Circle."
        action={
          <Link
            href="/home"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 py-2.5 text-[15px] leading-5 font-semibold text-on-primary hover:opacity-90"
          >
            Create a post
          </Link>
        }
      />
    );
  }

  return (
    <div>
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          viewerId={viewerId}
          onDeleted={() => {
            void queryClient.invalidateQueries({ queryKey: ["feed"] });
          }}
        />
      ))}
      <div ref={sentinelRef} aria-hidden="true" className="h-1" />
      {hasNextPage ? (
        <div className="flex justify-center py-4">
          <Button
            variant="secondary"
            loading={isFetchingNextPage}
            onClick={() => {
              void fetchNextPage();
            }}
          >
            Load more
          </Button>
        </div>
      ) : null}
    </div>
  );
}
