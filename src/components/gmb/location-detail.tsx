"use client";

import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AutomationForm } from "@/components/gmb/automation-form";
import { AutomationStatus } from "@/components/gmb/automation-status";
import { PostAutomationStatus } from "@/components/gmb/post-automation-status";
import { ContextForm } from "@/components/gmb/context-form";
import { LocationBadges } from "@/components/gmb/location-badges";
import { LogoManager } from "@/components/gmb/logo-manager";
import { ServicesManager } from "@/components/gmb/services-manager";
import { LocationToggleButton } from "@/components/gmb/location-toggle-button";
import { formatDateTime, formatRegularHours } from "@/components/gmb/format";
import {
  businessStatusLabel,
  isLocationVerified,
  isProfileExpired,
  locationTitle,
  syncStatusLabel,
} from "@/lib/gmbLocation";
import type { GmbLocation } from "@/types/gmb";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[160px_1fr] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm">{children}</dd>
    </div>
  );
}

/** A null Google-derived field is shown as unavailable — never replaced with invented data. */
function Value({ value }: { value: string | null | undefined }) {
  return value ? <>{value}</> : <span className="text-muted-foreground">Not available</span>;
}

function Hours({ location }: { location: GmbLocation }) {
  const lines = formatRegularHours(location.regular_hours);
  if (!lines) return <span className="text-muted-foreground">Not available</span>;
  return (
    <ul className="space-y-0.5">
      {lines.map((line, i) => (
        <li key={`${line}-${i}`}>{line}</li>
      ))}
    </ul>
  );
}

/**
 * Drill-down for one location. Two clearly separate groups: what Google says about the business
 * (read-only, cleared to null when Google Content retention expires) and Sendlo's own state for it
 * (enabled flag, sync status). Google-derived data is only ever displayed, never edited here.
 */
export function LocationDetail({
  accountId,
  location,
  backHref,
  reviewsHref,
  onRefresh,
  refreshing,
}: {
  accountId: string;
  location: GmbLocation;
  backHref: string;
  reviewsHref: string;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const expired = isProfileExpired(location);
  const title = locationTitle(location);

  return (
    <div className="space-y-4">
      <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" aria-hidden="true" /> All locations
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h2 className="break-words text-[15px] font-semibold tracking-tight">{title}</h2>
          <LocationBadges location={location} />
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Link href={reviewsHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
            View reviews
          </Link>
          <LocationToggleButton accountId={accountId} location={location} />
        </div>
      </div>

      {expired && (
        <div role="status" className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
          <p className="text-sm font-semibold">Profile data needs refreshing</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Google only lets Sendlo keep business details for a limited time, so this location&apos;s profile has
            been cleared. Your Sendlo settings are unchanged. Refresh your locations to load current details — you
            may need to enable the location again afterwards.
          </p>
          <Button variant="outline" size="sm" className="mt-3" disabled={refreshing} onClick={onRefresh}>
            <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
            {refreshing ? "Refreshing…" : "Refresh locations"}
          </Button>
        </div>
      )}

      <section aria-labelledby="gmb-google-profile" className="rounded-2xl border border-border bg-card px-4 py-2">
        <h3 id="gmb-google-profile" className="pt-2 text-[13px] font-semibold">
          Google profile
        </h3>
        <p className="text-[11px] text-muted-foreground">Read from Google. Sendlo never edits it.</p>
        <dl className="mt-1 divide-y divide-border">
          <Row label="Address">
            <Value value={location.address} />
          </Row>
          <Row label="Phone">
            <Value value={location.phone_number} />
          </Row>
          <Row label="Website">
            <Value value={location.website_uri} />
          </Row>
          <Row label="Category">
            <Value value={location.primary_category_name} />
          </Row>
          <Row label="Business status">
            <Value value={businessStatusLabel(location.business_status)} />
          </Row>
          <Row label="Verification">{isLocationVerified(location) ? "Verified on Google" : "Not verified"}</Row>
          <Row label="Opening hours">
            <Hours location={location} />
          </Row>
        </dl>
      </section>

      <section aria-labelledby="gmb-sendlo-state" className="rounded-2xl border border-border bg-card px-4 py-2">
        <h3 id="gmb-sendlo-state" className="pt-2 text-[13px] font-semibold">
          In Sendlo
        </h3>
        <p className="text-[11px] text-muted-foreground">Your selection and sync status for this location.</p>
        <dl className="mt-1 divide-y divide-border">
          <Row label="Automation">{location.enabled ? "Enabled" : "Not enabled"}</Row>
          <Row label="Profile sync">
            {syncStatusLabel(location.profile_sync_status)}
            {formatDateTime(location.last_profile_synced_at) && (
              <span className="text-muted-foreground"> · last {formatDateTime(location.last_profile_synced_at)}</span>
            )}
            {location.profile_sync_error && (
              <span className="mt-0.5 block text-xs text-destructive">{location.profile_sync_error}</span>
            )}
          </Row>
          <Row label="Review sync">
            {syncStatusLabel(location.review_sync_status)}
            {formatDateTime(location.last_review_sync_at) && (
              <span className="text-muted-foreground"> · last {formatDateTime(location.last_review_sync_at)}</span>
            )}
            {location.last_review_sync_error && (
              <span className="mt-0.5 block text-xs text-destructive">{location.last_review_sync_error}</span>
            )}
          </Row>
          <Row label="Next review sync">
            <Value value={formatDateTime(location.next_review_sync_at)} />
          </Row>
        </dl>
      </section>

      <section aria-labelledby="gmb-business-context" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-business-context" className="text-[13px] font-semibold">
          Business context
        </h3>
        <p className="mb-3 mt-0.5 text-[11px] text-muted-foreground">
          Details about your business that Sendlo uses when drafting. Saved by Sendlo — separate from your Google
          profile.
        </p>
        <ContextForm locationId={location.id} />
      </section>

      <section aria-labelledby="gmb-services" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-services" className="text-[13px] font-semibold">
          Services &amp; offerings
        </h3>
        <p className="mb-3 mt-0.5 text-[11px] text-muted-foreground">
          Sendlo uses these to choose and write posts. They are not added to your Google Business Profile.
        </p>
        <ServicesManager locationId={location.id} />
      </section>

      <section aria-labelledby="gmb-logo" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-logo" className="text-[13px] font-semibold">
          Logo
        </h3>
        <p className="mb-3 mt-0.5 text-[11px] text-muted-foreground">
          Saved by Sendlo — used to watermark generated post thumbnails, separate from your Google profile.
        </p>
        <LogoManager locationId={location.id} />
      </section>

      <section aria-labelledby="gmb-review-automation" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-review-automation" className="text-[13px] font-semibold">
          Review reply automation
        </h3>
        <p className="mb-3 mt-0.5 text-[11px] text-muted-foreground">Saved independently of the business context.</p>
        <AutomationForm locationId={location.id} />
      </section>

      <section aria-labelledby="gmb-automated-publishing" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-automated-publishing" className="text-[13px] font-semibold">
          Automatic review replies
        </h3>
        <p className="mb-3 mt-0.5 text-[11px] text-muted-foreground">
          A separate, explicit authorization from the toggle above — turning it on requires your deliberate consent.
        </p>
        <AutomationStatus locationId={location.id} />
      </section>

      <section aria-labelledby="gmb-post-automation" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="gmb-post-automation" className="text-[13px] font-semibold">
          Automatic approval of recurring posts
        </h3>
        <p className="mb-3 mt-0.5 text-[11px] text-muted-foreground">
          Separate from review replies — its own consent, and it only applies to recurring series you switch to automatic.
        </p>
        <PostAutomationStatus locationId={location.id} />
      </section>
    </div>
  );
}
