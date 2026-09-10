"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LocationForm } from "@/components/reviews/location-form";
import { LocationDetail } from "@/components/reviews/location-detail";
import { ReviewErrorState, ReviewLoading, ReviewEmptyState } from "@/components/reviews/review-states";
import { useReviewLocations } from "@/hooks/review/useReviewLocations";
import { useReviewParams } from "@/components/reviews/use-review-params";

/** O-03 list + drill-down into O-04/O-05. */
export function LocationsPanel({ businessId }: { businessId: string }) {
  const { location: selectedId, buildHref, go } = useReviewParams();
  const query = useReviewLocations(businessId);
  const [adding, setAdding] = useState(false);

  if (selectedId) {
    return <LocationDetail businessId={businessId} locationId={selectedId} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">Locations</h2>
        {!adding && query.data && query.data.length > 0 && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" aria-hidden="true" /> Add location
          </Button>
        )}
      </div>

      {adding && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-3 text-sm font-semibold">New location</h3>
          <LocationForm
            businessId={businessId}
            onCancel={() => setAdding(false)}
            onSaved={(loc) => {
              setAdding(false);
              go({ location: loc.id });
            }}
          />
        </div>
      )}

      {query.isPending && <ReviewLoading rows={3} label="Loading locations" />}
      {query.isError && <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && !adding && (
        <ReviewEmptyState
          icon={MapPin}
          title="Add a location"
          message="A location holds an address, the area you serve, and a default Google review link. Campaigns live under a location."
          action={
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus className="size-3.5" aria-hidden="true" /> Add location
            </Button>
          }
        />
      )}

      {query.data && query.data.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {query.data.map((loc) => (
            <li key={loc.id}>
              <Link
                href={buildHref({ location: loc.id })}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-secondary/60"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium text-foreground">{loc.name}</span>
                    {!loc.is_active && (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Inactive
                      </Badge>
                    )}
                  </span>
                  {loc.area_served && (
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">{loc.area_served}</span>
                  )}
                </span>
                <ArrowLeft className="size-4 shrink-0 rotate-180 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
