"use client";

import { useState } from "react";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CampaignForm } from "@/components/reviews/campaign-form";
import { CampaignDetail } from "@/components/reviews/campaign-detail";
import { ReviewErrorState, ReviewLoading, ReviewEmptyState } from "@/components/reviews/review-states";
import { useReviewCampaigns } from "@/hooks/review/useReviewCampaigns";
import { useReviewParams } from "@/components/reviews/use-review-params";

/** O-04 list under a location. */
export function CampaignsPanel({ businessId, locationId }: { businessId: string; locationId: string }) {
  const { campaign: selectedId, buildHref, go } = useReviewParams();
  const query = useReviewCampaigns(locationId);
  const [adding, setAdding] = useState(false);

  if (selectedId) {
    return <CampaignDetail businessId={businessId} locationId={locationId} campaignId={selectedId} />;
  }

  return (
    <section aria-labelledby="campaigns-h" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 id="campaigns-h" className="text-sm font-semibold">
          Campaigns
        </h3>
        {!adding && query.data && query.data.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" aria-hidden="true" /> New campaign
          </Button>
        )}
      </div>

      {adding && (
        <div className="rounded-2xl border border-border bg-card p-4">
          <h4 className="mb-3 text-sm font-semibold">New campaign</h4>
          <CampaignForm
            locationId={locationId}
            onCancel={() => setAdding(false)}
            onSaved={(c) => {
              setAdding(false);
              go({ campaign: c.id });
            }}
          />
        </div>
      )}

      {query.isPending && <ReviewLoading rows={2} label="Loading campaigns" />}
      {query.isError && <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />}

      {query.data && query.data.length === 0 && !adding && (
        <ReviewEmptyState
          icon={Megaphone}
          title="Create a campaign"
          message="Each campaign gives you a QR code and a public link customers use to leave a review."
          action={
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus className="size-3.5" aria-hidden="true" /> New campaign
            </Button>
          }
        />
      )}

      {query.data && query.data.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {query.data.map((c) => (
            <li key={c.id}>
              <Link
                href={buildHref({ campaign: c.id })}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-secondary/60"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium text-foreground">{c.name}</span>
                    <Badge
                      variant={c.is_active ? "secondary" : "outline"}
                      className={
                        c.is_active
                          ? "bg-success/15 text-[10px] text-success"
                          : "text-[10px] text-muted-foreground"
                      }
                    >
                      {c.is_active ? "Active" : "Paused"}
                    </Badge>
                  </span>
                  <span className="mt-0.5 block text-xs capitalize text-muted-foreground">
                    {c.campaign_type.toLowerCase()}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
