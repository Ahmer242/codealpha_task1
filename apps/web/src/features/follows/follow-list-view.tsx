"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { UserSummaryDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { ApiClientError, apiRequestPaginated } from "@/lib/api-client";
import { dedupeById } from "@/lib/cache-sync";
import { UserListRow } from "./user-list-row";

export interface FollowListViewProps {
  username: string;
  kind: "followers" | "following";
}

export function FollowListView({ username, kind }: FollowListViewProps) {
  const meQuery = useMeQuery();

  const listQuery = useInfiniteQuery({
    queryKey: [kind, username],
    queryFn: ({ pageParam }) => {
      const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : "";
      return apiRequestPaginated<UserSummaryDto>(
        `/users/${encodeURIComponent(username)}/${kind}${qs}`,
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(username) && Boolean(meQuery.data),
    retry: (count, err) => !(err instanceof ApiClientError && err.status === 404) && count < 1,
  });

  const users = dedupeById(listQuery.data?.pages.flatMap((page) => page.data) ?? []);

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Link
          href={`/u/${username}`}
          aria-label={`Back to @${username}`}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-text hover:bg-bg"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <h1 className="font-heading text-[22px] leading-7 font-semibold text-text">@{username}</h1>
      </div>

      <nav
        aria-label="Follow lists"
        className="grid grid-cols-2 border-b border-border bg-surface text-center"
      >
        <Link
          href={`/u/${username}/followers`}
          aria-current={kind === "followers" ? "page" : undefined}
          className={`flex min-h-11 items-center justify-center border-b-2 text-[15px] leading-5 font-semibold transition duration-150 ${
            kind === "followers"
              ? "border-primary text-primary"
              : "border-transparent text-text-muted hover:text-text"
          }`}
        >
          Followers
        </Link>
        <Link
          href={`/u/${username}/following`}
          aria-current={kind === "following" ? "page" : undefined}
          className={`flex min-h-11 items-center justify-center border-b-2 text-[15px] leading-5 font-semibold transition duration-150 ${
            kind === "following"
              ? "border-primary text-primary"
              : "border-transparent text-text-muted hover:text-text"
          }`}
        >
          Following
        </Link>
      </nav>

      {listQuery.isLoading ? (
        <div className="flex flex-col gap-3 p-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : listQuery.isError ? (
        listQuery.error instanceof ApiClientError && listQuery.error.status === 404 ? (
          <EmptyState
            title="This page isn't available."
            description="The account may not exist or isn't visible to you."
          />
        ) : (
          <div className="p-4">
            <ErrorState
              message={
                listQuery.error instanceof Error
                  ? listQuery.error.message
                  : `Couldn't load ${kind}.`
              }
              offline={
                listQuery.error instanceof ApiClientError && listQuery.error.code === "OFFLINE"
              }
              onRetry={() => {
                void listQuery.refetch();
              }}
            />
          </div>
        )
      ) : users.length === 0 ? (
        <EmptyState
          title={kind === "followers" ? "No followers yet" : "Not following anyone yet"}
        />
      ) : (
        <div>
          {users.map((user) => (
            <UserListRow key={user.id} user={user} />
          ))}
          {listQuery.hasNextPage ? (
            <div className="flex justify-center py-4">
              <Button
                variant="secondary"
                loading={listQuery.isFetchingNextPage}
                onClick={() => {
                  void listQuery.fetchNextPage();
                }}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
