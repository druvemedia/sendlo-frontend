"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Camera, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import {
  useUploadBusinessLogo,
  useDeleteBusinessLogo,
  useUploadBusinessWelcomeImage,
  useDeleteBusinessWelcomeImage,
} from "@/hooks/review/useReviewBusinesses";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import type { BusinessResponse } from "@/types/review";
import type { UseMutationResult } from "@tanstack/react-query";

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
// Matches review-service's BUSINESS_IMAGE_MAX_BYTES default — the server
// re-validates regardless; this only saves the owner a round trip.
const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

function validateFile(file: File): string | null {
  if (file.size > IMAGE_MAX_BYTES) return "That image is too large — max 8MB.";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return "Use a JPEG, PNG, or WEBP image.";
  }
  return null;
}

type UploadMutation = UseMutationResult<BusinessResponse, unknown, File, unknown>;
type RemoveMutation = UseMutationResult<BusinessResponse, unknown, void, unknown>;

/**
 * Owner-managed branding shown on the public collector's landing screen
 * (logo + welcome/banner) — plan §11/§13. Uploads are immediate, independent
 * of the business-details form's own "Save changes", same UX as the account
 * settings avatar control (`SettingsProfilePanel`). Only rendered in edit
 * mode: a business must exist before it can own branding images.
 */
export function BusinessBrandingPanel({ business }: { business: BusinessResponse }) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const uploadLogo = useUploadBusinessLogo(business.id);
  const deleteLogo = useDeleteBusinessLogo(business.id);
  const uploadBanner = useUploadBusinessWelcomeImage(business.id);
  const deleteBanner = useDeleteBusinessWelcomeImage(business.id);

  // The upload/delete response already carries the new URL (§14 — never
  // re-fetch to find out what changed). Track it locally so the preview
  // updates the instant the mutation settles, without waiting on this
  // component's parent to re-render with fresh `business` props — while
  // still resyncing if the caller ever passes a genuinely different
  // business (id/prop change), e.g. switching businesses in the switcher.
  const [logoUrl, setLogoUrl] = useState(business.logo_url);
  const [bannerUrl, setBannerUrl] = useState(business.welcome_image_url);
  useEffect(() => setLogoUrl(business.logo_url), [business.id, business.logo_url]);
  useEffect(() => setBannerUrl(business.welcome_image_url), [business.id, business.welcome_image_url]);

  function handleSelect(
    e: React.ChangeEvent<HTMLInputElement>,
    upload: UploadMutation,
    label: string,
    extractUrl: (updated: BusinessResponse) => string | null,
    onUpdated: (url: string | null) => void,
  ) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file next time
    if (!file) return;

    const problem = validateFile(file);
    if (problem) {
      toast.error(problem);
      return;
    }

    upload.mutate(file, {
      onSuccess: (updated) => {
        onUpdated(extractUrl(updated));
        toast.success(`${label} updated`);
      },
      onError: (err) =>
        toast.error(err instanceof ApiError ? getDisplayMessage(err) : `Couldn't upload that ${label.toLowerCase()}.`),
    });
  }

  function handleRemove(remove: RemoveMutation, label: string, onUpdated: (url: null) => void) {
    if (!window.confirm(`Remove the ${label.toLowerCase()}?`)) return;
    remove.mutate(undefined, {
      onSuccess: () => {
        onUpdated(null);
        toast.success(`${label} removed`);
      },
      onError: (err) =>
        toast.error(err instanceof ApiError ? getDisplayMessage(err) : `Couldn't remove the ${label.toLowerCase()}.`),
    });
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-[15px] font-semibold tracking-tight">Branding</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Shown on the review page customers see when they scan your QR code. Both are optional.
      </p>

      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-[13px] font-medium">Logo</p>
          <div className="group/logo relative mt-2 size-20">
            <div className="flex size-20 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary/60">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- owner preview of the same review-service-hosted image the public collector loads directly; no next/image optimization needed for a small settings thumbnail.
                <img src={logoUrl} alt="" className="size-full object-cover" />
              ) : (
                <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />
              )}
            </div>
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploadLogo.isPending}
              aria-label="Change logo"
              className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/logo:opacity-100 disabled:opacity-100"
            >
              {uploadLogo.isPending ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => handleSelect(e, uploadLogo, "Logo", (u) => u.logo_url, setLogoUrl)}
              className="hidden"
            />
          </div>
          {logoUrl && (
            <button
              type="button"
              onClick={() => handleRemove(deleteLogo, "Logo", setLogoUrl)}
              disabled={deleteLogo.isPending}
              className="mt-2 text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50"
            >
              Remove logo
            </button>
          )}
        </div>

        <div>
          <p className="text-[13px] font-medium">Welcome banner</p>
          <div className="group/banner relative mt-2 h-24 w-full overflow-hidden rounded-xl border border-border bg-secondary/60">
            {bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- same reasoning as the logo above.
              <img src={bannerUrl} alt="" className="size-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center">
                <ImageIcon className="size-6 text-muted-foreground" aria-hidden="true" />
              </div>
            )}
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              disabled={uploadBanner.isPending}
              aria-label="Change welcome banner"
              className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover/banner:opacity-100 disabled:opacity-100"
            >
              {uploadBanner.isPending ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            </button>
            <input
              ref={bannerInputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => handleSelect(e, uploadBanner, "Welcome banner", (u) => u.welcome_image_url, setBannerUrl)}
              className="hidden"
            />
          </div>
          {bannerUrl && (
            <button
              type="button"
              onClick={() => handleRemove(deleteBanner, "Welcome banner", setBannerUrl)}
              disabled={deleteBanner.isPending}
              className="mt-2 text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50"
            >
              Remove banner
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
