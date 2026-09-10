"use client";

import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { isReviewNotFound, reviewErrorMessage, reviewRequestId } from "@/lib/reviewErrors";

/** Loading placeholder for a panel — matched to the eventual layout to avoid CLS. */
export function ReviewLoading({ rows = 3, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <span className="sr-only" role="status">
        {label}…
      </span>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function ReviewInlineSpinner({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      {label}
    </span>
  );
}

/**
 * The one place a `/review/*` failure is rendered. 404 → "not found in your
 * account" empty state; everything else → a retryable banner with the request id.
 */
export function ReviewErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  if (isReviewNotFound(error)) {
    return (
      <div className={cn("flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-10 text-center", className)}>
        <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <Inbox className="size-4.5" aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold">Not found in your account</p>
        <p className="max-w-xs text-xs text-muted-foreground">{reviewErrorMessage(error)}</p>
      </div>
    );
  }

  const requestId = reviewRequestId(error);
  return (
    <div role="alert" className={cn("rounded-2xl border border-destructive/20 bg-destructive/5 p-4", className)}>
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm text-destructive">{reviewErrorMessage(error)}</p>
          {requestId && <p className="mt-1 text-[11px] text-muted-foreground">Reference: {requestId}</p>}
          {onRetry && (
            <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Domain empty state ("Create your first …") — distinct from `empty-panel` which is for unbacked features. */
export function ReviewEmptyState({
  icon: Icon = Inbox,
  title,
  message,
  action,
}: {
  icon?: typeof Inbox;
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-border py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="text-sm font-semibold">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{message}</p>
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}
