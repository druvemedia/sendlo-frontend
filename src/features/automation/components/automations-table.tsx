"use client";

import Link from "next/link";
import { Images, MoreHorizontal, Pause, Play, Trash2, Workflow as WorkflowIcon, Zap } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useUpdateAutomation } from "@/hooks/automation/useUpdateAutomation";
import { useDeleteAutomation } from "@/hooks/automation/useDeleteAutomation";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useInstagramUsernameMap } from "@/hooks/instagram/useInstagramUsername";
import { MATCH_TYPE_LABELS } from "@/constants/matchTypes";
import { formatDate } from "@/lib/format";
import type { Automation } from "@/types/automation";

function AutomationTableRow({ automation, username }: { automation: Automation; username: string | undefined }) {
  const updateAutomation = useUpdateAutomation(automation.id);
  const remove = useDeleteAutomation();

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-1.5">
          <Link
            href={`/dashboard/automations/${automation.id}`}
            className="font-medium hover:text-primary hover:underline"
          >
            {automation.keyword}
          </Link>
          {automation.media_scope === "SPECIFIC_MEDIA" && (
            <span title="Scoped to one post">
              <Images className="size-3.5 shrink-0 text-muted-foreground" />
            </span>
          )}
          {automation.workflow_id && (
            <span title={`Workflow v${automation.workflow_version}`}>
              <WorkflowIcon className="size-3.5 shrink-0 text-primary" />
            </span>
          )}
        </div>
      </TableCell>
      <TableCell>
        <StatusBadge status={automation.enabled ? "active" : "paused"} />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Avatar className="size-5">
            <AvatarFallback className="text-[10px]">{(username ?? "IG")[0].toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="text-sm text-muted-foreground">{username ? `@${username}` : "—"}</span>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="outline">{MATCH_TYPE_LABELS[automation.match_type]}</Badge>
      </TableCell>
      <TableCell className="text-right tabular-nums">{automation.priority}</TableCell>
      <TableCell className="text-sm text-muted-foreground">{formatDate(automation.created_at)}</TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" />}>
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => updateAutomation.mutate({ enabled: !automation.enabled })}>
              {automation.enabled ? (
                <>
                  <Pause className="size-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="size-4" />
                  Activate
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => remove.mutate(automation.id)}>
              <Trash2 className="size-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

export function AutomationsTable({ limit }: { limit?: number }) {
  const { data: automations, isLoading, isError, error, refetch } = useAutomations();
  const { data: accounts } = useInstagramAccounts();
  const usernames = useInstagramUsernameMap(accounts);

  const rows = limit ? automations?.slice(0, limit) : automations;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: limit ?? 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (isError) {
    return <QueryErrorState error={error} onRetry={() => refetch()} />;
  }

  if (!rows || rows.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title="No automations yet"
        description="Create your first automation to start turning comments into DMs."
        action={<Button render={<Link href="/dashboard/automations/new" />}>Create automation</Button>}
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Keyword</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Account</TableHead>
            <TableHead>Match type</TableHead>
            <TableHead className="text-right">Priority</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="w-9" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((automation) => (
            <AutomationTableRow
              key={automation.id}
              automation={automation}
              username={usernames.get(automation.instagram_account_id)}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
