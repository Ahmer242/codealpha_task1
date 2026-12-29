import { WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`animate-pulse rounded-lg bg-border/70 ${className}`} />
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <p className="font-heading text-[22px] leading-7 font-semibold text-text">{title}</p>
      {description ? (
        <p className="max-w-sm text-[15px] leading-5 text-text-muted">{description}</p>
      ) : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  offline = false,
  onRetry,
}: {
  message: string;
  offline?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface px-6 py-10 text-center"
    >
      {offline ? <WifiOff className="h-6 w-6 text-text-muted" aria-hidden="true" /> : null}
      <p className="text-[17px] leading-6 font-semibold text-text">
        {offline ? "You're offline. Reconnect to continue." : message}
      </p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
