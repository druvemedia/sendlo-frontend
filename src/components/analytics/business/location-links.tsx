"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLinkGoogleLocation } from "@/hooks/analytics/useBusinessAnalytics";
import { suggestGoogleLocation } from "@/lib/businessAnalytics";
import { ApiError } from "@/services/error";
import type { AnalyticsLocation, QrCampaignRow } from "@/types/businessAnalytics";
import { Card, CardHeader } from "./parts";

function linkError(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) return "That location is no longer available. Reload the page and try again.";
  if (error instanceof ApiError && error.status === 502) return "The Google location couldn't be checked just now. Nothing was changed.";
  return "Couldn't save. Nothing was changed. Please try again.";
}

function LinkRow({ place, google }: { place: QrCampaignRow; google: AnalyticsLocation[] }) {
  const link = useLinkGoogleLocation();
  const current = place.gmb_location_id ?? "";
  const [choice, setChoice] = useState(current);
  // A linked location that is no longer the owner's or is turned off can't be named, only replaced or removed.
  const unknown = current !== "" && !google.some((g) => g.id === current);
  const suggestion = current ? null : suggestGoogleLocation(place, google);
  const id = `link-${place.location_id}`;

  function save() {
    link.mutate({ locationId: place.location_id, gmbLocationId: choice || null }, { onError: () => setChoice(current) });
  }

  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <label htmlFor={id} className="min-w-0">
          <span className="block truncate text-[13.5px] font-medium">{place.location_name}</span>
          <span className="block truncate text-[12px] text-muted-foreground">{place.business_name}</span>
        </label>
        <div className="flex items-center gap-2">
          <select
            id={id}
            value={choice}
            disabled={link.isPending}
            onChange={(e) => {
              setChoice(e.target.value);
              link.reset();
            }}
            className="h-9 min-w-0 flex-1 truncate rounded-lg border border-input bg-card px-2.5 text-[13px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:w-60 sm:flex-none"
          >
            <option value="">Not linked</option>
            {unknown && <option value={current}>A location that isn&rsquo;t available</option>}
            {google.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name ?? "Unnamed location"}
              </option>
            ))}
          </select>
          <Button size="lg" variant="outline" disabled={choice === current || link.isPending} onClick={save} aria-label={`Save link for ${place.location_name}`}>
            {link.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Save
          </Button>
        </div>
      </div>
      {suggestion && choice === "" && (
        <p className="mt-1.5 text-[12.5px] text-muted-foreground">
          Looks like {suggestion.name}.{" "}
          <button
            type="button"
            onClick={() => setChoice(suggestion.id)}
            className="font-medium text-accent-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            Choose it
          </button>
        </p>
      )}
      {link.isError && (
        <p role="alert" className="mt-1.5 text-[12.5px] text-red-700 dark:text-destructive">
          {linkError(link.error)}
        </p>
      )}
      {link.isSuccess && (
        <p role="status" className="mt-1.5 text-[12.5px] text-muted-foreground">
          Saved.
        </p>
      )}
    </li>
  );
}

/** Lets the owner say which Google location each review location is. Nothing is linked without pressing Save. */
export function LocationLinks({ campaigns, google }: { campaigns: QrCampaignRow[]; google: AnalyticsLocation[] }) {
  const places = [...new Map(campaigns.map((c) => [c.location_id, c])).values()].sort((a, b) =>
    a.location_name.localeCompare(b.location_name),
  );
  if (places.length === 0 || google.length === 0) return null;
  return (
    <Card aria-label="Link to Google locations">
      <CardHeader
        title="Link to Google locations"
        detail="Say which Google profile each place is, and its QR results show up when you choose that location above."
      />
      <ul className="mt-4 divide-y divide-border">
        {places.map((place) => (
          <LinkRow key={place.location_id} place={place} google={google} />
        ))}
      </ul>
    </Card>
  );
}
