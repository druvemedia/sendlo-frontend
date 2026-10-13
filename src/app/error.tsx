"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * GMB-RECOVERY-1: root route-segment error boundary. Without it an uncaught render error anywhere
 * outside the `/gmb` and `/reviews` boundaries fell through to Next's bare default screen. Those two
 * route boundaries are closer to their pages and still catch their own errors first.
 *
 * Renders inside the root layout (theme, query and auth providers are intact). Shows fixed copy only —
 * never the thrown error's message, digest or stack. It does not catch failures outside the React tree
 * (e.g. a script that never loads before the app boots, or an unhandled promise rejection).
 */
export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <div role="alert" className="max-w-sm space-y-1.5">
        <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
        <p className="text-sm text-muted-foreground">
          This page couldn&apos;t be displayed. Try again, or reload the page.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </div>
    </div>
  );
}
