"use client";

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import type { BlockedUserDto } from "@circle/shared";
import { useToast } from "@/components/providers";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { ApiClientError, apiRequest, apiRequestPaginated } from "@/lib/api-client";

export function BlockedUsersSection() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  const blocksQuery = useInfiniteQuery({
    queryKey: ["blocks"],
    queryFn: ({ pageParam }) => {
      const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : "";
      return apiRequestPaginated<BlockedUserDto>(`/me/blocks${qs}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  async function handleUnblock(user: BlockedUserDto) {
    setUnblockingId(user.id);
    try {
      await apiRequest(`/users/${encodeURIComponent(user.id)}/block`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["blocks"] });
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
      await queryClient.invalidateQueries({ queryKey: ["suggestions"] });
      showToast({ message: `Unblocked @${user.username}.`, variant: "info" });
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't unblock user.",
        variant: "danger",
      });
    } finally {
      setUnblockingId(null);
    }
  }

  const blockedUsers = blocksQuery.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section aria-label="Blocked users" className="flex flex-col gap-3 border-t border-border pt-6">
      <h2 className="font-heading text-[22px] leading-7 font-semibold text-text">Blocked users</h2>

      {blocksQuery.isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-14 w-full" />
        </div>
      ) : blocksQuery.isError ? (
        <ErrorState
          message="Couldn't load blocked users."
          offline={
            blocksQuery.error instanceof ApiClientError && blocksQuery.error.code === "OFFLINE"
          }
          onRetry={() => {
            void blocksQuery.refetch();
          }}
        />
      ) : blockedUsers.length === 0 ? (
        <p className="text-[15px] leading-5 text-text-muted">You haven&apos;t blocked anyone.</p>
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-2xl border border-border">
          {blockedUsers.map((user) => (
            <div key={user.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <Link href={`/u/${user.username}`} className="flex min-w-0 items-center gap-3">
                <Avatar src={user.avatarUrl} name={user.displayName} size={40} />
                <div className="min-w-0">
                  <p className="truncate text-[15px] leading-5 font-semibold text-text">
                    {user.displayName}
                  </p>
                  <p className="truncate text-[14px] leading-5 text-text-muted">@{user.username}</p>
                </div>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                loading={unblockingId === user.id}
                onClick={() => {
                  void handleUnblock(user);
                }}
              >
                Unblock
              </Button>
            </div>
          ))}
          {blocksQuery.hasNextPage ? (
            <div className="flex justify-center p-3">
              <Button
                variant="secondary"
                size="sm"
                loading={blocksQuery.isFetchingNextPage}
                onClick={() => {
                  void blocksQuery.fetchNextPage();
                }}
              >
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
