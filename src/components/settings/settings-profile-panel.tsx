"use client";

import { Loader2 } from "lucide-react";
import { useMe } from "@/hooks/auth/useMe";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function SettingsProfilePanel() {
  const { data: user, isLoading, isError, error, refetch } = useMe();

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="text-[15px] font-semibold tracking-tight">Profile</p>
      <p className="mt-0.5 text-xs text-muted-foreground">Your account identity — this is how Sendlo recognizes you.</p>

      {isLoading ? (
        <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" />
      ) : isError || !user ? (
        <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
          {error instanceof ApiError ? getDisplayMessage(error) : "Couldn't load your profile."}
          <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-5 flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-primary to-[#6C5CE7] text-[19px] font-bold text-white">
              {initials(user.name)}
            </span>
            <div>
              <p className="text-[16px] font-semibold">{user.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Member since {formatDistanceToNow(new Date(user.created_at), { addSuffix: true })}
              </p>
            </div>
          </div>

          <div className="mt-5 divide-y divide-border">
            <div className="flex items-center justify-between py-3.5">
              <div>
                <p className="text-[13.5px] font-medium">Email</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
              <span
                className={
                  user.email_verified
                    ? "rounded-full bg-success/15 px-2.5 py-1 text-[10.5px] font-semibold text-success"
                    : "rounded-full bg-secondary px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground"
                }
              >
                {user.email_verified ? "Verified" : "Unverified"}
              </span>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <div>
                <p className="text-[13.5px] font-medium">Phone</p>
                <p className="text-xs text-muted-foreground">{user.phone ?? "Not added yet"}</p>
              </div>
              <span
                className={
                  user.phone_verified
                    ? "rounded-full bg-success/15 px-2.5 py-1 text-[10.5px] font-semibold text-success"
                    : "rounded-full bg-secondary px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground"
                }
              >
                {user.phone_verified ? "Verified" : "Unverified"}
              </span>
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-secondary/60 p-3.5 text-[12px] leading-relaxed text-muted-foreground">
            Your name isn&apos;t editable yet — reach out to support if it needs to change. Email and phone can be
            changed under Security.
          </div>
        </>
      )}
    </div>
  );
}
