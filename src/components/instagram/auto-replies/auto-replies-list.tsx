"use client";

import Link from "next/link";
import { Zap, MessageSquare, Reply, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProcessFlow } from "@/components/shared/process-flow";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useUpdateAutomation } from "@/hooks/automation/useUpdateAutomation";
import { useDeleteAutomation } from "@/hooks/automation/useDeleteAutomation";
import { Automation } from "@/types/automation";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { cn } from "@/lib/utils";

interface AutoRepliesListProps {
  /** Pre-filtered to the workspace's currently-selected Instagram account. */
  automations: Automation[];
}

export function AutoRepliesList({ automations }: AutoRepliesListProps) {
  const { isLoading } = useAutomations();
  const updateAutomation = useUpdateAutomation();
  const deleteAutomation = useDeleteAutomation();

  function handleDelete(a: Automation) {
    if (!window.confirm(`Delete the Auto Reply for "${a.keyword}"? This can't be undone from here.`)) return;
    deleteAutomation.mutate(a.id, {
      onSuccess: () => toast.success("Auto Reply deleted"),
      onError: (err) => toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't delete this Auto Reply."),
    });
  }

  return (
    <div className="rounded-2xl border border-primary/25 bg-accent/40 p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[17px] font-semibold tracking-tight">Auto Replies</p>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[10.5px] font-semibold text-primary">
          <Zap className="size-3" />
          Core feature
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">Real automations already running on this account.</p>

      <ProcessFlow
        nodes={[
          { icon: MessageSquare, label: "Someone comments" },
          { icon: Zap, label: "Sendlo replies", accent: true },
          { icon: Reply, label: "You follow up" },
        ]}
      />

      <div className="mb-3 flex items-center justify-between">
        <p className="text-[12.5px] font-medium text-muted-foreground">
          {automations?.length ? `${automations.length} rule${automations.length === 1 ? "" : "s"}` : ""}
        </p>
        <Button size="sm" render={<Link href="/instagram/auto-replies/new" />}>
          Create Auto Reply
        </Button>
      </div>

      {isLoading && !automations?.length ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-secondary" />
          ))}
        </div>
      ) : !automations?.length ? (
        <div className="rounded-xl bg-card p-5 text-center">
          <p className="text-[13px] text-muted-foreground">
            No Auto Replies yet — create your first one to start replying automatically.
          </p>
          <Button size="sm" className="mt-3" render={<Link href="/instagram/auto-replies/new" />}>
            Create Auto Reply
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl bg-card px-4">
          {automations.map((a) => (
            <div
              key={a.id}
              className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 py-3 sm:grid-cols-[auto_1fr_auto_auto_auto]"
            >
              <div className="flex w-fit items-center gap-1.5">
                <span className="rounded-lg border border-border px-2.5 py-1 text-[12px] font-semibold">
                  &ldquo;{a.keyword}&rdquo;
                </span>
                {a.follow_gate_enabled && (
                  <span
                    title="This Auto Reply has a Follow Gate step — protected content only sends once the commenter follows the account."
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-1 text-[10.5px] font-medium text-muted-foreground"
                  >
                    <UserPlus className="size-3" /> Follow-gated
                  </span>
                )}
              </div>
              <span className="hidden truncate text-[12.5px] text-muted-foreground sm:block">{a.message_template}</span>
              <button
                type="button"
                onClick={() => updateAutomation.mutate({ id: a.id, input: { enabled: !a.enabled } })}
                disabled={updateAutomation.isPending}
                className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", a.enabled ? "bg-success" : "bg-border")}
                aria-label={a.enabled ? "Disable this Auto Reply" : "Enable this Auto Reply"}
              >
                <span
                  className={cn(
                    "absolute top-0.5 size-4 rounded-full bg-white transition-all",
                    a.enabled ? "right-0.5" : "left-0.5"
                  )}
                />
              </button>
              <Button variant="outline" size="sm" render={<Link href={`/instagram/auto-replies/${a.id}/edit`} />}>
                Edit
              </Button>
              <button
                type="button"
                onClick={() => handleDelete(a)}
                disabled={deleteAutomation.isPending}
                aria-label={`Delete the Auto Reply for "${a.keyword}"`}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
