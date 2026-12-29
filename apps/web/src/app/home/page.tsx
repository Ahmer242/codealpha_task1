"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";

export default function HomePage() {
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
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">Home</h1>
      </div>

      {meQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-4">
          <Skeleton className="h-24 w-full" />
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
        <EmptyState
          title={`Welcome, ${meQuery.data.displayName}`}
          description="Your profile is ready. Post composer and chronological feeds arrive in Phases 4 and 5."
          action={
            <Link
              href={`/u/${meQuery.data.username}`}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 py-2.5 text-[15px] leading-5 font-semibold text-on-primary hover:opacity-90"
            >
              View your profile
            </Link>
          }
        />
      ) : null}
    </AppShell>
  );
}
