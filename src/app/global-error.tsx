"use client";

import "./globals.css";

/**
 * GMB-RECOVERY-1: last-resort boundary for an error in the ROOT layout itself (its providers), which
 * `app/error.tsx` cannot catch. It replaces the root layout, so it renders its own <html>/<body> and
 * imports the global styles directly. Deliberately depends on no app component or provider — any of
 * them may be what failed. Fixed copy only; never the error's message, digest or stack.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background px-6 text-center text-foreground">
          <div role="alert" className="max-w-sm space-y-1.5">
            <h1 className="text-lg font-semibold tracking-tight">Sendlo couldn&apos;t load</h1>
            <p className="text-sm text-muted-foreground">Something went wrong. Try again, or reload the page.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium"
            >
              Reload page
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
