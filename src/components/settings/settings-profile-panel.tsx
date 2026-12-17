"use client";

import { useRef, useState } from "react";
import { Loader2, Camera, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/auth/useMe";
import { useUpdateProfile } from "@/hooks/auth/useUpdateProfile";
import { useUploadAvatar } from "@/hooks/auth/useUploadAvatar";
import { useDeleteAvatar } from "@/hooks/auth/useDeleteAvatar";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";

const AVATAR_ACCEPT = "image/jpeg,image/png,image/webp";
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function SettingsProfilePanel() {
  const { data: user, isLoading, isError, error, refetch } = useMe();
  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();
  const deleteAvatar = useDeleteAvatar();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  function startEditingName() {
    setNameDraft(user?.name ?? "");
    setNameError(null);
    setEditingName(true);
  }

  function saveName() {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError("Name can't be empty");
      return;
    }
    if (trimmed.length > 255) {
      setNameError("Keep it under 255 characters");
      return;
    }
    updateProfile.mutate(
      { name: trimmed },
      {
        onSuccess: () => {
          setEditingName(false);
          toast.success("Name updated");
        },
        onError: (err) => {
          if (err instanceof ApiError && err.errors.some((e) => e.field === "name")) {
            setNameError(err.errors.find((e) => e.field === "name")!.message);
          } else {
            toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't update your name.");
          }
        },
      }
    );
  }

  function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file next time
    if (!file) return;

    if (file.size > AVATAR_MAX_BYTES) {
      toast.error("That image is too large — max 5MB.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Use a JPEG, PNG, or WEBP image.");
      return;
    }

    uploadAvatar.mutate(file, {
      onSuccess: () => toast.success("Photo updated"),
      onError: (err) => toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't upload that photo."),
    });
  }

  function handleRemoveAvatar() {
    if (!window.confirm("Remove your profile photo?")) return;
    deleteAvatar.mutate(undefined, {
      onSuccess: () => toast.success("Photo removed"),
      onError: (err) => toast.error(err instanceof ApiError ? getDisplayMessage(err) : "Couldn't remove your photo."),
    });
  }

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
            <div className="group/avatar relative">
              <Avatar size="lg" className="size-14">
                <AvatarImage src={user.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="bg-gradient-to-br from-primary to-[#6C5CE7] text-[19px] font-bold text-white">
                  {initials(user.name)}
                </AvatarFallback>
              </Avatar>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadAvatar.isPending}
                aria-label="Change photo"
                className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100 disabled:opacity-100"
              >
                {uploadAvatar.isPending ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept={AVATAR_ACCEPT}
                onChange={handleAvatarSelect}
                className="hidden"
              />
            </div>
            <div>
              {editingName ? (
                <div className="flex items-center gap-1.5">
                  <Input
                    autoFocus
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveName();
                      if (e.key === "Escape") setEditingName(false);
                    }}
                    disabled={updateProfile.isPending}
                    className="h-9 w-48 rounded-lg text-[15px]"
                  />
                  <button
                    type="button"
                    onClick={saveName}
                    disabled={updateProfile.isPending}
                    aria-label="Save name"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-success hover:bg-success/10 disabled:opacity-50"
                  >
                    {updateProfile.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    disabled={updateProfile.isPending}
                    aria-label="Cancel"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-50"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={startEditingName} className="group/name flex items-center gap-1.5 text-left">
                  <p className="text-[16px] font-semibold">{user.name}</p>
                  <Pencil className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover/name:opacity-100" />
                </button>
              )}
              {nameError && <p className="mt-1 text-xs text-destructive">{nameError}</p>}
              <p className={cn("text-xs text-muted-foreground", !editingName && "mt-0.5")}>
                Member since {formatDistanceToNow(new Date(user.created_at), { addSuffix: true })}
              </p>
              {user.avatar_url && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={deleteAvatar.isPending}
                  className="mt-1 text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50"
                >
                  Remove photo
                </button>
              )}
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
                <p className="text-xs text-muted-foreground">{user.phone ? formatPhone(user.phone) : "Not added yet"}</p>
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
            Email and phone can be changed under Security.
          </div>
        </>
      )}
    </div>
  );
}
