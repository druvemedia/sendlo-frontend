"use client";

import { useState } from "react";
import { formatDistanceToNow, format } from "date-fns";
import { Laptop, Smartphone, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/auth/useMe";
import { useSessions } from "@/hooks/auth/useSessions";
import { useLoginHistory } from "@/hooks/auth/useLoginHistory";
import { useRevokeAllSessions } from "@/hooks/auth/useRevokeAllSessions";
import { useGoogleUnlink } from "@/hooks/auth/useGoogleUnlink";
import { VerifyPhoneDialog } from "@/components/instagram/verify-phone-dialog";
import { ChangePasswordDialog } from "@/components/settings/change-password-dialog";
import { ChangeEmailDialog } from "@/components/settings/change-email-dialog";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";

function deviceIcon(os: string | null) {
  if (os?.toLowerCase().includes("ios") || os?.toLowerCase().includes("android")) return Smartphone;
  return Laptop;
}

export function SettingsSecurityPanel() {
  const { data: user } = useMe();
  const { data: sessions, isLoading: sessionsLoading, isError: sessionsError, error: sessionsErrObj, refetch: refetchSessions } = useSessions();
  const { data: history, isLoading: historyLoading, isError: historyError, error: historyErrObj, refetch: refetchHistory } = useLoginHistory();
  const revokeAll = useRevokeAllSessions();
  const googleUnlink = useGoogleUnlink();

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-6">
        <p className="text-[15px] font-semibold tracking-tight">Security</p>
        <p className="mt-0.5 text-xs text-muted-foreground">Passwords, sign-in methods, and where you&apos;re logged in.</p>

        <div className="mt-4 divide-y divide-border">
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">Password</p>
              <p className="text-xs text-muted-foreground">Change your account password</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setPasswordOpen(true)}>
              Change password
            </Button>
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">Email</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEmailOpen(true)}>
              Change email
            </Button>
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">Phone</p>
              <p className="text-xs text-muted-foreground">{user?.phone ?? "Not added yet"}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setPhoneOpen(true)}>
              {user?.phone ? "Change phone" : "Add phone"}
            </Button>
          </div>
          <div className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-[13.5px] font-medium">Google</p>
              <p className="text-xs text-muted-foreground">Sign in with Google</p>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                className={
                  user?.google_linked
                    ? "rounded-full bg-success/15 px-2.5 py-1 text-[10.5px] font-semibold text-success"
                    : "rounded-full bg-secondary px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground"
                }
              >
                {user?.google_linked ? "Linked" : "Not linked"}
              </span>
              {user?.google_linked ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={googleUnlink.isPending}
                  onClick={() => {
                    if (window.confirm("Unlink your Google account? You can link it again anytime from login.")) {
                      googleUnlink.mutate();
                    }
                  }}
                >
                  Unlink
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled title="Link Google by signing in with it from the login screen">
                  Link
                </Button>
              )}
            </div>
          </div>
          {!user?.google_linked && (
            <p className="pb-3.5 text-[11px] text-muted-foreground">
              Google links automatically the next time you sign in with it — there&apos;s no separate link action from here.
            </p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[15px] font-semibold tracking-tight">Sessions</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Devices currently signed in to your account.</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={revokeAll.isPending}
            onClick={() => {
              if (window.confirm("Log out of every device, including this one?")) revokeAll.mutate();
            }}
          >
            Log out of all devices
          </Button>
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">This signs out every device, including this one.</p>

        {sessionsLoading ? (
          <Loader2 className="mt-4 size-5 animate-spin text-muted-foreground" />
        ) : sessionsError ? (
          <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
            {sessionsErrObj instanceof ApiError ? getDisplayMessage(sessionsErrObj) : "Couldn't load sessions."}
            <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetchSessions()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-border">
            {[...(sessions ?? [])]
              .sort(
                (a, b) =>
                  new Date(b.last_seen_at ?? b.created_at).getTime() - new Date(a.last_seen_at ?? a.created_at).getTime()
              )
              .map((s) => {
                const Icon = deviceIcon(s.os);
                return (
                  <div key={s.id} className="flex items-center gap-3 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[12.5px] font-semibold">
                        {s.browser ?? "Unknown browser"} on {s.os ?? "Unknown OS"}
                        {s.is_current && (
                          <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                            This device
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {s.last_seen_at
                          ? `Last active ${formatDistanceToNow(new Date(s.last_seen_at), { addSuffix: true })}`
                          : `Signed in ${formatDistanceToNow(new Date(s.created_at), { addSuffix: true })}`}
                      </p>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-6">
        <p className="text-[15px] font-semibold tracking-tight">Login history</p>
        <p className="mt-0.5 text-xs text-muted-foreground">Your last few sign-ins, for your own awareness.</p>

        {historyLoading ? (
          <Loader2 className="mt-4 size-5 animate-spin text-muted-foreground" />
        ) : historyError ? (
          <div className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[12.5px] text-destructive">
            {historyErrObj instanceof ApiError ? getDisplayMessage(historyErrObj) : "Couldn't load login history."}
            <Button variant="outline" size="sm" className="mt-3 block" onClick={() => refetchHistory()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-border">
            {history?.map((h, i) => (
              <div key={i} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-[12.5px] font-medium">
                    {h.browser ?? "Unknown"} · {h.os ?? "Unknown"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{format(new Date(h.created_at), "MMM d, h:mm a")}</p>
                </div>
                <span
                  className={
                    h.active
                      ? "rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success"
                      : "rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                  }
                >
                  {h.active ? "Active" : "Ended"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <ChangeEmailDialog open={emailOpen} onClose={() => setEmailOpen(false)} />
      <VerifyPhoneDialog open={phoneOpen} onClose={() => setPhoneOpen(false)} />
    </div>
  );
}
