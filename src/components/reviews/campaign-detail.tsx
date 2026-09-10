"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CampaignForm } from "@/components/reviews/campaign-form";
import { QrPanel } from "@/components/reviews/qr-panel";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import {
  useDeleteCampaign,
  useReviewCampaign,
  useSetCampaignActive,
} from "@/hooks/review/useReviewCampaigns";
import { useReviewParams } from "@/components/reviews/use-review-params";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { CAMPAIGN_TYPES } from "@/components/reviews/campaign-form";

/** O-04 detail (General) + O-05 (QR & Link). */
export function CampaignDetail({
  businessId,
  locationId,
  campaignId,
}: {
  businessId: string;
  locationId: string;
  campaignId: string;
}) {
  void businessId;
  const { buildHref, go } = useReviewParams();
  const query = useReviewCampaign(campaignId);
  const setActive = useSetCampaignActive(locationId, campaignId);
  const del = useDeleteCampaign(locationId);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "deactivate" | null>(null);

  if (query.isPending) return <ReviewLoading rows={3} label="Loading campaign" />;
  if (query.isError) return <ReviewErrorState error={query.error} />;
  const c = query.data;
  const typeLabel = CAMPAIGN_TYPES.find((t) => t.value === c.campaign_type)?.label ?? c.campaign_type;

  return (
    <div className="space-y-5" role="region" aria-label={`Campaign: ${c.name}`}>
      <Link
        href={buildHref({ campaign: null })}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Campaigns
      </Link>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
            <span className="truncate">{c.name}</span>
            <Badge
              variant={c.is_active ? "secondary" : "outline"}
              className={c.is_active ? "bg-success/15 text-[10px] text-success" : "text-[10px] text-muted-foreground"}
            >
              {c.is_active ? "Active" : "Paused"}
            </Badge>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{typeLabel} placement</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={setActive.isPending}
            onClick={() => (c.is_active ? setConfirm("deactivate") : setActive.mutate(true))}
          >
            {c.is_active ? "Deactivate" : "Activate"}
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setConfirm("delete")}>
            Delete
          </Button>
        </div>
      </div>

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="qr">QR &amp; Link</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="pt-4">
          {editing ? (
            <CampaignForm
              locationId={locationId}
              campaign={c}
              onCancel={() => setEditing(false)}
              onSaved={() => setEditing(false)}
            />
          ) : (
            <div className="space-y-4">
              <dl className="space-y-1.5 text-sm">
                <div className="flex gap-2">
                  <dt className="w-40 shrink-0 text-muted-foreground">Public link</dt>
                  <dd className="min-w-0 break-all">{c.public_review_url}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-40 shrink-0 text-muted-foreground">Google URL override</dt>
                  <dd className="min-w-0 break-all">
                    {c.google_review_url || <span className="text-muted-foreground">Uses the location default</span>}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-40 shrink-0 text-muted-foreground">Customers are sent to</dt>
                  <dd className="min-w-0 break-all">
                    {c.effective_google_review_url || (
                      <span className="text-warning">Nothing set — customers get a copy-only flow</span>
                    )}
                  </dd>
                </div>
              </dl>
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                Edit campaign
              </Button>
            </div>
          )}
        </TabsContent>

        <TabsContent value="qr" className="pt-4">
          <QrPanel campaign={c} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirm === "deactivate"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Deactivate this campaign?"
        description="Its QR code and link stop working immediately. Customers who scan see a “no longer active” page."
        confirmLabel="Deactivate"
        destructive
        loading={setActive.isPending}
        onConfirm={() => setActive.mutateAsync(false).finally(() => setConfirm(null))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this campaign?"
        description={
          <>
            This permanently removes the campaign. Its QR code and public link stop working.
            {del.error ? ` (${reviewErrorMessage(del.error)})` : ""}
          </>
        }
        confirmLabel="Delete campaign"
        destructive
        loading={del.isPending}
        onConfirm={() => del.mutateAsync(campaignId).then(() => go({ campaign: null }))}
      />
    </div>
  );
}
