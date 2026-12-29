"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { OwnProfileDto, UserSummaryDto } from "@circle/shared";
import { Avatar } from "@/components/ui/avatar";
import { ErrorState, Skeleton } from "@/components/ui/states";
import { apiRequest } from "@/lib/api-client";
import { FollowButton } from "./follow-button";

export function WhoToFollow({ profile }: { profile: OwnProfileDto | null }) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");

  const suggestionsQuery = useQuery({
    queryKey: ["suggestions"],
    queryFn: () => apiRequest<UserSummaryDto[]>("/suggestions"),
    enabled: Boolean(profile),
    staleTime: 60_000,
  });

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = searchTerm.trim();
    if (trimmed.length >= 2) {
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search");
    }
  }

  if (!profile) {
    return null;
  }

  const suggestions = suggestionsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={handleSearchSubmit}
        role="search"
        aria-label="Search Circle"
        className="relative"
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
        />
        <input
          type="search"
          aria-label="Search people"
          placeholder="Search people"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
          }}
          className="min-h-11 w-full rounded-full border border-control-border bg-surface pr-4 pl-10 text-[16px] text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
      </form>

      <section
        aria-label="Who to follow"
        className="rounded-2xl border border-border bg-surface p-4"
      >
        <h2 className="font-heading text-[18px] leading-6 font-semibold text-text">
          Who to follow
        </h2>

        {suggestionsQuery.isLoading ? (
          <div className="mt-3 flex flex-col gap-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : suggestionsQuery.isError ? (
          <div className="mt-3">
            <ErrorState
              message="Couldn't load suggestions."
              onRetry={() => {
                void suggestionsQuery.refetch();
              }}
            />
          </div>
        ) : suggestions.length === 0 ? (
          <p className="mt-3 text-[14px] leading-5 text-text-muted">No suggestions right now.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {suggestions.map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-2">
                <Link
                  href={`/u/${user.username}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <Avatar src={user.avatarUrl} name={user.displayName} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] leading-5 font-semibold text-text">
                      {user.displayName}
                    </p>
                    <p className="truncate text-[14px] leading-5 text-text-muted">
                      @{user.username}
                    </p>
                  </div>
                </Link>
                <FollowButton
                  userId={user.id}
                  username={user.username}
                  isFollowing={user.isFollowing}
                  compact
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
