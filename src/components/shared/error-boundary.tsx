"use client";

import { Component, type ReactNode } from "react";
import { ErrorBanner } from "@/components/shared/error-banner";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Custom fallback. Receives the error and a `reset` that clears the boundary. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
  /** Fires once when an error is first caught — for logging / analytics. */
  onError?: (error: Error) => void;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Minimal client React error boundary. Next's App Router `error.tsx` covers
 * render errors thrown during a route transition; this covers everything else a
 * client subtree can throw after mount (a workspace panel, a lazy chunk, a
 * mis-shaped API payload) without taking down the whole app shell.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    if (this.props.fallback) return this.props.fallback(error, this.reset);

    return (
      <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
        <ErrorBanner message={error.message || "Something went wrong."} />
        <Button variant="outline" size="sm" className="mt-3" onClick={this.reset}>
          Try again
        </Button>
      </div>
    );
  }
}
