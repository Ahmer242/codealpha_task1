"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PostDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { PostCard } from "@/features/posts/post-card";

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
  const meQuery = useMeQuery();
  const [recentPosts, setRecentPosts] = useState<PostDto[]>([]);

  useEffect(() => {
    if (meQuery.data === null) {
      router.replace("/onboarding");
    }
  }, [meQuery.data, router]);

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="border-b border-border px-4 py-4">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Home</h1>
      </div>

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
          <PostComposer
            profile={meQuery.data}
            onPublished={(post) => {
              setRecentPosts((prev) => [post, ...prev]);
            }}
          />
          {recentPosts.length > 0 ? (
            <div>
              {recentPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  viewerId={meQuery.data?.id}
                  onUpdated={(updated) => {
                    setRecentPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                  }}
                  onDeleted={(id) => {
                    setRecentPosts((prev) => prev.filter((p) => p.id !== id));
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Your feed is empty. Find people to follow."
              description="Following and Explore timelines arrive in Phase 5. You can publish posts above or view your profile."
              action={
                <Link
                  href={`/u/${meQuery.data.username}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 py-2.5 text-[15px] leading-5 font-semibold text-on-primary hover:opacity-90"
                >
                  View your profile
                </Link>
              }
            />
          )}
        </>
      ) : null}
    </AppShell>
  );
}
