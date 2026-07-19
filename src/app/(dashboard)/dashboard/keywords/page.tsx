"use client";

import Link from "next/link";
import { KeyRound } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { useAutomations } from "@/hooks/automation/useAutomations";
import { useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { MATCH_TYPE_LABELS } from "@/constants/matchTypes";

// Keywords aren't a separate backend resource — each automation carries
// exactly one keyword/match_type pair (guide §03 automation-service models).
// This page is a client-side view over GET /automation, not its own endpoint.
export default function KeywordsPage() {
  const { data: automations, isLoading } = useAutomations();
  const { data: accounts } = useInstagramAccounts();

  const rows = automations?.slice().sort((a, b) => b.priority - a.priority);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Keywords" description="Every trigger word across your automations, ranked by priority." />

      {isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && rows?.length === 0 && (
        <EmptyState icon={KeyRound} title="No keywords yet" description="Keywords appear once you create automations." />
      )}

      {!isLoading && rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Keyword</TableHead>
                <TableHead>Account</TableHead>
                <TableHead>Match type</TableHead>
                <TableHead className="text-right">Priority</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((automation) => {
                const username = accounts?.find((a) => a.id === automation.instagram_account_id)?.username;
                return (
                  <TableRow key={automation.id}>
                    <TableCell>
                      <Link
                        href={`/dashboard/automations/${automation.id}`}
                        className="text-sm hover:text-primary hover:underline"
                      >
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{automation.keyword}</code>
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{username ? `@${username}` : "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{MATCH_TYPE_LABELS[automation.match_type]}</Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{automation.priority}</TableCell>
                    <TableCell>
                      <StatusBadge status={automation.enabled ? "active" : "inactive"} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
