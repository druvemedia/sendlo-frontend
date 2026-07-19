"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Laptop, Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useSessions, useRevokeAllSessions } from "@/hooks/auth/useSessions";
import { useLogout } from "@/hooks/auth/useLogout";
import { formatDate } from "@/lib/format";

// "Your devices" screen — only ever-active sessions, guide §01 §8. There is no
// per-session revoke endpoint, only revoke-all (which also logs the caller out).
export function SessionsSection() {
  const { data: sessions, isLoading } = useSessions();
  const revokeAll = useRevokeAllSessions();
  const handleLogout = useLogout();
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handleRevokeAll() {
    try {
      await revokeAll.mutateAsync();
      toast.success("All devices have been logged out");
      await handleLogout();
    } catch {
      toast.error("Couldn't revoke sessions. Try again.");
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {sessions?.map((session) => (
          <div
            key={session.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
          >
            <div className="flex items-center gap-3">
              {/Android|iOS/.test(session.os ?? "") ? (
                <Smartphone className="size-4 text-muted-foreground" />
              ) : (
                <Laptop className="size-4 text-muted-foreground" />
              )}
              <div>
                <p className="text-sm font-medium">
                  {session.device_name ?? `${session.browser ?? "Unknown browser"} on ${session.os ?? "Unknown OS"}`}
                  {session.is_current && (
                    <Badge variant="outline" className="ml-2 text-xs">
                      This device
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {session.login_method.replace("_", " ").toLowerCase()} · last seen{" "}
                  {session.last_seen_at ? formatDate(session.last_seen_at) : "—"}
                </p>
              </div>
            </div>
          </div>
        ))}
        {!sessions?.length && <p className="text-sm text-muted-foreground">No active sessions.</p>}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogTrigger render={<Button variant="destructive" className="w-fit" />}>
          Log out of all devices
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out everywhere?</AlertDialogTitle>
            <AlertDialogDescription>
              This revokes every session, including this one — you&apos;ll be signed out immediately and need
              to log in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevokeAll} disabled={revokeAll.isPending}>
              {revokeAll.isPending && <Loader2 className="size-4 animate-spin" />}
              Log out everywhere
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
