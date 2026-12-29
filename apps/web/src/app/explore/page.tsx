"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppShell } from "@/components/app-shell";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { FeedTabs } from "@/features/feed/feed-tabs";
import { FeedView } from "@/features/feed/feed-view";

export default function ExplorePage() {
  const router = useRouter();
  const meQuery = useMeQuery();

  useEffect(() => {
    if (meQuery.data === null) {
      router.replace("/onboarding");
    }
  }, [meQuery.data, router]);

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="border-b border-border px-4 py-4">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Explore</h1>
      </div>
      <FeedTabs active="explore" />

      {meQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : meQuery.isError ? (
        <div className="p-4">
          <ErrorState
            message={
              meQuery.error instanceof Error ? meQuery.error.message : "Couldn't load explore."
            }
            onRetry={() => {
              void meQuery.refetch();
            }}
          />
        </div>
      ) : meQuery.data ? (
        <FeedView scope="explore" viewerId={meQuery.data.id} />
      ) : null}
    </AppShell>
  );
}
