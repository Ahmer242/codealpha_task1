"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import type { PublicProfileDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { ProfileHeader } from "@/components/profile-header";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { ApiClientError, apiRequest } from "@/lib/api-client";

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
          <EmptyState
            title="No posts yet"
            description="Posts from this account will appear here once Phase 4 is active."
          />
        </>
      ) : null}
    </AppShell>
  );
}
