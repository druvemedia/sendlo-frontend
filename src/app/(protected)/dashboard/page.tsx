"use client";

import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/auth/useMe";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Placeholder landing screen — validates the login/register flow end-to-end. The real dashboard
 * (widgets, sidebar, activity feed) is a separate build; this only proves auth actually works.
 */
export default function DashboardPage() {
  const { data: user, isLoading } = useMe();
  const { logout } = useAuth();

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user.name}</h1>
        <p className="text-sm text-muted-foreground">You&apos;re signed in to Sendlo.</p>
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-sm">
        <Row label="Email" value={user.email} verified={user.email_verified} />
        <Row label="Phone" value={user.phone ?? "Not added"} verified={user.phone_verified} />
        <Row label="Google account" value={user.google_linked ? "Linked" : "Not linked"} verified={user.google_linked} />
      </div>

      <Button variant="outline" onClick={logout}>
        Log out
      </Button>
    </div>
  );
}

function Row({ label, value, verified }: { label: string; value: string; verified: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5 font-medium">
        {value}
        {verified ? (
          <CheckCircle2 className="size-4 text-success" />
        ) : (
          <XCircle className="size-4 text-muted-foreground" />
        )}
      </span>
    </div>
  );
}
