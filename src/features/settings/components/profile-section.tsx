"use client";

import { toast } from "sonner";
import { Loader2, ShieldCheck, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/auth/useMe";
import { useGoogleUnlink } from "@/hooks/auth/useGoogleAuth";
import { EmailChangeDialog } from "@/features/settings/components/email-change-dialog";
import { PhoneChangeDialog } from "@/features/settings/components/phone-change-dialog";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { ApiError } from "@/lib/api/envelope";

function VerifiedBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <Badge variant="outline" className="gap-1 text-emerald-600 dark:text-emerald-400">
      <ShieldCheck className="size-3" /> Verified
    </Badge>
  ) : (
    <Badge variant="outline" className="gap-1 text-amber-600 dark:text-amber-400">
      <ShieldAlert className="size-3" /> Not verified
    </Badge>
  );
}

export function ProfileSection() {
  const { data: user, isLoading } = useMe();
  const googleUnlink = useGoogleUnlink();

  async function handleUnlink() {
    try {
      await googleUnlink.mutateAsync();
      toast.success("Google account unlinked");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't unlink your Google account.");
    }
  }

  if (isLoading || !user) {
    return (
      <div className="flex flex-col gap-4 sm:max-w-md">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 sm:max-w-md">
      {/* Display-name editing has no backend endpoint (no PATCH /me) — name is
          set once at registration. Guide §03: "Editing a display name is not
          implemented in backend." */}
      <div className="flex flex-col gap-1.5">
        <Label>Full name</Label>
        <p className="text-sm text-foreground">{user.name}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Email</Label>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm">{user.email}</span>
            <VerifiedBadge verified={user.email_verified} />
          </div>
          <EmailChangeDialog trigger={<Button variant="ghost" size="sm">Change</Button>} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Phone number</Label>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm">{user.phone ?? "Not added yet"}</span>
            {user.phone && <VerifiedBadge verified={user.phone_verified} />}
          </div>
          <PhoneChangeDialog
            trigger={
              <Button variant="ghost" size="sm">
                {user.phone ? "Change" : "Add"}
              </Button>
            }
          />
        </div>
        {!user.phone_verified && (
          <p className="text-xs text-muted-foreground">
            A verified phone number is required to create automations.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Google account</Label>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
          <span className="text-sm">{user.google_linked ? "Linked" : "Not linked"}</span>
          {user.google_linked ? (
            <Button variant="ghost" size="sm" onClick={handleUnlink} disabled={googleUnlink.isPending}>
              {googleUnlink.isPending && <Loader2 className="size-4 animate-spin" />}
              Unlink
            </Button>
          ) : (
            <GoogleSignInButton />
          )}
        </div>
      </div>
    </div>
  );
}
