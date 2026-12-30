"use client";

import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { PostDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { FeedTabs } from "@/features/feed/feed-tabs";
import { FeedView } from "@/features/feed/feed-view";
import type { PaginatedResult } from "@/lib/api-client";

const PostComposer = dynamic(
  () => import("@/features/posts/composer").then((m) => m.PostComposer),
  {
    loading: () => (
      <div className="border-b border-border p-4">
        <Skeleton className="h-28 w-full" />
      </div>
    ),
  },
);

export default function HomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const meQuery = useMeQuery();

  useEffect(() => {
    if (meQuery.data === null) {
      router.replace("/onboarding");
    }
  }, [meQuery.data, router]);

  function handlePublished(post: PostDto) {
    queryClient.setQueryData<InfiniteData<PaginatedResult<PostDto>>>(
      ["feed", "following"],
      (old) => {
        if (!old || old.pages.length === 0) {
          return {
            pages: [{ data: [post], nextCursor: null }],
            pageParams: [null],
          };
        }
        const first = old.pages[0];
        if (!first) {
          return {
            pages: [{ data: [post], nextCursor: null }],
            pageParams: [null],
          };
        }
        return {
          ...old,
          pages: [
            { ...first, data: [post, ...first.data.filter((existing) => existing.id !== post.id)] },
            ...old.pages.slice(1),
          ],
        };
      },
    );
    void queryClient.invalidateQueries({ queryKey: ["feed", "explore"] });
  }

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="border-b border-border px-4 py-4">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Home</h1>
      </div>
      <FeedTabs active="following" />

      {meQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : meQuery.isError ? (
        <div className="p-4">
          <ErrorState
            message={meQuery.error instanceof Error ? meQuery.error.message : "Couldn't load home."}
            onRetry={() => {
              void meQuery.refetch();
            }}
          />
        </div>
      ) : meQuery.data ? (
        <>
          <PostComposer profile={meQuery.data} onPublished={handlePublished} />
          <FeedView scope="following" viewerId={meQuery.data.id} />
        </>
      ) : null}
    </AppShell>
  );
}
