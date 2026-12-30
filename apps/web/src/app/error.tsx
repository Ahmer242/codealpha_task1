"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void error;
  }, [error]);

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4"
    >
      <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold">Something went wrong</h1>
        <p className="text-[17px] leading-[26px] text-text-muted">
          We couldn&apos;t load this page. Try again in a moment.
        </p>
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
