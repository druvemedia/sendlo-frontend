"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocationForm } from "@/components/reviews/location-form";
import { CampaignsPanel } from "@/components/reviews/campaigns-panel";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { useDeleteLocation, useReviewLocation, useUpdateLocation } from "@/hooks/review/useReviewLocations";
import { useReviewParams } from "@/components/reviews/use-review-params";
import { reviewErrorMessage } from "@/lib/reviewErrors";

/** O-03 detail + O-04/O-05 campaigns for one location. */
export function LocationDetail({ businessId, locationId }: { businessId: string; locationId: string }) {
  const { buildHref, go } = useReviewParams();
  const query = useReviewLocation(locationId);
  const update = useUpdateLocation(businessId, locationId);
  const del = useDeleteLocation(businessId);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "deactivate" | null>(null);

  if (query.isPending) return <ReviewLoading rows={3} label="Loading location" />;
  if (query.isError) return <ReviewErrorState error={query.error} />;
  const loc = query.data;

  return (
    <div className="space-y-6">
      <Link
        href={buildHref({ location: null, campaign: null })}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> All locations
      </Link>

      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold tracking-tight">{loc.name}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {loc.is_active ? "Active" : "Inactive"}
              {loc.area_served ? ` · ${loc.area_served}` : ""}
            </p>
          </div>
          {!editing && (
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => (loc.is_active ? setConfirm("deactivate") : update.mutate({ is_active: true }))}
                disabled={update.isPending}
              >
                {loc.is_active ? "Deactivate" : "Activate"}
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setConfirm("delete")}>
                Delete
              </Button>
            </div>
          )}
        </div>

        {editing ? (
          <div className="mt-4">
            <LocationForm
              businessId={businessId}
              location={loc}
              onCancel={() => setEditing(false)}
              onSaved={() => setEditing(false)}
            />
          </div>
        ) : (
          <dl className="mt-4 space-y-1.5 text-sm">
            {loc.address && (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted-foreground">Address</dt>
                <dd className="whitespace-pre-wrap">{loc.address}</dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="w-28 shrink-0 text-muted-foreground">Google URL</dt>
              <dd className="min-w-0 break-all">
                {loc.google_review_url || <span className="text-muted-foreground">Not set</span>}
              </dd>
            </div>
          </dl>
        )}
      </section>

      <CampaignsPanel businessId={businessId} locationId={locationId} />

      <ConfirmDialog
        open={confirm === "deactivate"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Deactivate this location?"
        description="Every campaign under it stops working. Customers who scan an old QR code see a “no longer active” page."
        confirmLabel="Deactivate"
        destructive
        loading={update.isPending}
        onConfirm={() =>
          update.mutateAsync({ is_active: false }).finally(() => setConfirm(null))
        }
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this location?"
        description={
          <>
            This permanently removes the location and its campaigns. Existing QR codes stop working.
            {del.error ? ` (${reviewErrorMessage(del.error)})` : ""}
          </>
        }
        confirmLabel="Delete location"
        destructive
        loading={del.isPending}
        onConfirm={() =>
          del.mutateAsync(locationId).then(() => go({ location: null, campaign: null }))
        }
      />
    </div>
  );
}
