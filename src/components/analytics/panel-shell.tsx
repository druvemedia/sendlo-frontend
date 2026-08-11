import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

interface PanelShellProps<T> {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
  data: T | undefined;
  children: (data: T) => React.ReactNode;
}

/** Shared loading/error boilerplate for every analytics tab — each tab fetches/loads independently,
 * so a slow tab never blocks the rest of the screen. Analytics endpoints never 404 for "no data yet"
 * (zero-activity workspaces get a normal 200 with zeroed fields), so an error here always means a
 * real failure worth retrying, not an empty state. */
export function PanelShell<T>({ isLoading, isError, error, refetch, data, children }: PanelShellProps<T>) {
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load this data."}
        </div>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return <>{children(data)}</>;
}
