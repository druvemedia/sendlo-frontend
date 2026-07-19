"use client";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLoginHistory } from "@/hooks/auth/useLoginHistory";
import { formatDate } from "@/lib/format";

// Distinct shape from /sessions — up to 50 most recent, includes
// revoked/expired rows, no is_current. Guide §01 §8.
export function LoginHistorySection() {
  const { data: history, isLoading } = useLoginHistory();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (!history?.length) {
    return <p className="text-sm text-muted-foreground">No login activity yet.</p>;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Device</TableHead>
          <TableHead>Method</TableHead>
          <TableHead>When</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {history.map((entry, i) => (
          <TableRow key={i}>
            <TableCell className="text-sm">
              {entry.browser ?? "Unknown browser"} on {entry.os ?? "Unknown OS"}
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">
              {entry.login_method.replace("_", " ").toLowerCase()}
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">{formatDate(entry.created_at)}</TableCell>
            <TableCell>
              <Badge variant="outline" className={entry.active ? "text-emerald-600 dark:text-emerald-400" : ""}>
                {entry.active ? "Active" : "Ended"}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
