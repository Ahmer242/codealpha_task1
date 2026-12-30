"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Search as SearchIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { LIMITS, type UserSummaryDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { UserListRow } from "@/features/follows/user-list-row";
import { ApiClientError, apiRequestPaginated } from "@/lib/api-client";
import { dedupeById } from "@/lib/cache-sync";

function SearchInner({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const meQuery = useMeQuery();
  const [inputValue, setInputValue] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery.trim());

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(inputValue.trim());
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [inputValue]);

  const canSearch =
    Boolean(meQuery.data) &&
    debouncedQuery.length >= LIMITS.SEARCH_MIN &&
    debouncedQuery.length <= LIMITS.SEARCH_MAX;

  const searchQuery = useInfiniteQuery({
    queryKey: ["user-search", debouncedQuery],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ q: debouncedQuery });
      if (pageParam) {
        qs.set("cursor", pageParam);
      }
      return apiRequestPaginated<UserSummaryDto>(`/search/users?${qs.toString()}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: canSearch,
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = inputValue.trim();
    setDebouncedQuery(trimmed);
    if (trimmed.length >= LIMITS.SEARCH_MIN) {
      router.replace(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.replace("/search");
    }
  }

  const users = dedupeById(searchQuery.data?.pages.flatMap((page) => page.data) ?? []);
  const trimmedInput = inputValue.trim();

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="border-b border-border px-4 py-4">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Search</h1>
        <form onSubmit={handleSubmit} role="search" aria-label="Search people" className="mt-3">
          <div className="relative">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              aria-label="Search people by name or username"
              placeholder="Search people by name or @username"
              maxLength={LIMITS.SEARCH_MAX}
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
              }}
              className="min-h-11 w-full rounded-full border border-control-border bg-surface pr-4 pl-10 text-[16px] text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </div>
          {trimmedInput.length === 1 ? (
            <p className="mt-1.5 text-[14px] leading-5 text-text-muted">
              Enter at least {LIMITS.SEARCH_MIN} characters to search.
            </p>
          ) : null}
        </form>
      </div>

      {trimmedInput.length < LIMITS.SEARCH_MIN ? (
        <EmptyState
          title="Find people on Circle"
          description="Type at least 2 characters to search by username or display name."
        />
      ) : searchQuery.isLoading ? (
        <div className="flex flex-col gap-3 p-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : searchQuery.isError ? (
        <div className="p-4">
          <ErrorState
            message={
              searchQuery.error instanceof Error
                ? searchQuery.error.message
                : "Couldn't load search results."
            }
            offline={
              searchQuery.error instanceof ApiClientError && searchQuery.error.code === "OFFLINE"
            }
            onRetry={() => {
              void searchQuery.refetch();
            }}
          />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          title="No people found"
          description={`No visible accounts match "${debouncedQuery}".`}
        />
      ) : (
        <div>
          {users.map((user) => (
            <UserListRow key={user.id} user={user} />
          ))}
          {searchQuery.hasNextPage ? (
            <div className="flex justify-center py-4">
              <Button
                variant="secondary"
                loading={searchQuery.isFetchingNextPage}
                onClick={() => {
                  void searchQuery.fetchNextPage();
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

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  return <SearchInner key={initialQuery} initialQuery={initialQuery} />;
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[640px] p-4">
          <Skeleton className="h-12 w-full" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
