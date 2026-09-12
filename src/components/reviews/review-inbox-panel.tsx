"use client";

import { useMemo } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Inbox, MessageSquareWarning, Star } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ReviewEmptyState, ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { FeedbackInboxList, InboxPager, ReviewInboxList } from "@/components/reviews/review-inbox-items";
import { useReviewInboxFeedback, useReviewInboxReviews } from "@/hooks/review/useReviewInbox";
import { useReviewLocations } from "@/hooks/review/useReviewLocations";
import { useReviewCampaigns } from "@/hooks/review/useReviewCampaigns";
import { useReviewParams, type InboxTab, INBOX_TABS } from "@/components/reviews/use-review-params";
import type { PagedResult } from "@/types/review";

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-input/30";

const PAGE_SIZE = 20;

const TAB_LABEL: Record<InboxTab, string> = { reviews: "Reviews", feedback: "Private Feedback" };

/**
 * GAP-3 — the owner reviews / private-feedback inbox. Two server-backed,
 * separately-paginated resources (`GET /review/reviews`, `GET /review/feedback`)
 * behind one tab switch — see `src/types/review.ts`'s module docstring for why
 * they aren't merged into one list. All filters + pagination are server-side;
 * nothing here re-sorts, re-filters, or re-paginates client-side.
 */
export function ReviewInboxPanel({ businessId }: { businessId: string }) {
  const { inboxTab, location, campaign, rating, dateFrom, dateTo, page, go } = useReviewParams();

  const locations = useReviewLocations(businessId);
  // The campaign filter is scoped to a chosen location — there is no
  // "all campaigns for a business" listing endpoint to populate it otherwise
  // (campaigns nest under locations; see review-service's own route shape).
  const campaigns = useReviewCampaigns(location);

  const locationNameFor = useMemo(() => {
    const map = new Map((locations.data ?? []).map((l) => [l.id, l.name]));
    return (id: string) => map.get(id);
  }, [locations.data]);
  const campaignNameFor = useMemo(() => {
    const map = new Map((campaigns.data ?? []).map((c) => [c.id, c.name]));
    return (id: string) => map.get(id);
  }, [campaigns.data]);

  // 4-5 for reviews, 1-3 for feedback — matches the backend's own per-endpoint
  // domain (a rating outside it 422s server-side); the picker simply never
  // offers an invalid value in the first place.
  const ratingOptions = inboxTab === "reviews" ? [5, 4] : [3, 2, 1];
  const ratingForTab = rating && ratingOptions.includes(rating) ? rating : undefined;

  // Only the active tab's query is enabled — switching tabs is the branch
  // filter (module docstring), and there is no reason to fetch the inactive
  // branch's page in the background.
  const reviews = useReviewInboxReviews(
    {
      business_id: businessId,
      campaign_id: campaign,
      location_id: location,
      rating: ratingForTab,
      date_from: dateFrom,
      date_to: dateTo,
      page,
      page_size: PAGE_SIZE,
    },
    inboxTab === "reviews",
  );
  const feedback = useReviewInboxFeedback(
    {
      business_id: businessId,
      campaign_id: campaign,
      location_id: location,
      rating: ratingForTab,
      date_from: dateFrom,
      date_to: dateTo,
      page,
      page_size: PAGE_SIZE,
    },
    inboxTab === "feedback",
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        The actual reviews and private feedback your campaigns have collected.
      </p>

      <div className="rounded-2xl border border-border bg-card p-3.5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="ib-location" className="block text-xs font-medium text-muted-foreground">
              Location
            </label>
            <select
              id="ib-location"
              className={`${SELECT_CLASS} mt-1`}
              value={location ?? ""}
              onChange={(e) => go({ location: e.target.value || null, campaign: null })}
            >
              <option value="">All locations</option>
              {(locations.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ib-campaign" className="block text-xs font-medium text-muted-foreground">
              Campaign
            </label>
            <select
              id="ib-campaign"
              className={`${SELECT_CLASS} mt-1`}
              value={campaign ?? ""}
              disabled={!location}
              onChange={(e) => go({ campaign: e.target.value || null })}
            >
              <option value="">{location ? "All campaigns" : "Pick a location first"}</option>
              {(campaigns.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ib-rating" className="block text-xs font-medium text-muted-foreground">
              Rating
            </label>
            <select
              id="ib-rating"
              className={`${SELECT_CLASS} mt-1`}
              value={ratingForTab ?? ""}
              onChange={(e) => go({ rating: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Any rating</option>
              {ratingOptions.map((r) => (
                <option key={r} value={r}>
                  {r} star{r === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="ib-from" className="block text-xs font-medium text-muted-foreground">
                From
              </label>
              <input
                id="ib-from"
                type="date"
                className={`${SELECT_CLASS} mt-1`}
                value={dateFrom ?? ""}
                max={dateTo || undefined}
                onChange={(e) => go({ dateFrom: e.target.value || null })}
              />
            </div>
            <div>
              <label htmlFor="ib-to" className="block text-xs font-medium text-muted-foreground">
                To
              </label>
              <input
                id="ib-to"
                type="date"
                className={`${SELECT_CLASS} mt-1`}
                value={dateTo ?? ""}
                min={dateFrom || undefined}
                onChange={(e) => go({ dateTo: e.target.value || null })}
              />
            </div>
          </div>
        </div>
      </div>

      <Tabs value={inboxTab} onValueChange={(v) => go({ inboxTab: v as InboxTab, rating: null })}>
        <TabsList>
          {INBOX_TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="reviews" className="pt-4">
          {inboxTab === "reviews" && (
            <InboxSection
              query={reviews}
              emptyIcon={Star}
              emptyTitle="No reviews yet"
              emptyMessage="Once a customer rates 4-5 stars and finishes a review, it will show up here."
              onPageChange={(p) => go({ page: p })}
              render={(items) => (
                <ReviewInboxList items={items} locationNameFor={locationNameFor} campaignNameFor={campaignNameFor} />
              )}
            />
          )}
        </TabsContent>

        <TabsContent value="feedback" className="pt-4">
          {inboxTab === "feedback" && (
            <InboxSection
              query={feedback}
              emptyIcon={MessageSquareWarning}
              emptyTitle="No private feedback yet"
              emptyMessage="Feedback from customers who rated 1-3 stars stays private and shows up here."
              onPageChange={(p) => go({ page: p })}
              render={(items) => (
                <FeedbackInboxList items={items} locationNameFor={locationNameFor} campaignNameFor={campaignNameFor} />
              )}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function InboxSection<T>({
  query,
  emptyIcon,
  emptyTitle,
  emptyMessage,
  onPageChange,
  render,
}: {
  query: UseQueryResult<PagedResult<T>>;
  emptyIcon: typeof Inbox;
  emptyTitle: string;
  emptyMessage: string;
  onPageChange: (page: number) => void;
  render: (items: T[]) => React.ReactNode;
}) {
  if (query.isPending) return <ReviewLoading rows={3} label="Loading" />;
  if (query.isError) return <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />;

  const { items, meta } = query.data;

  if (items.length === 0) {
    return <ReviewEmptyState icon={emptyIcon} title={emptyTitle} message={emptyMessage} />;
  }

  return (
    <div className="space-y-3">
      {render(items)}
      <InboxPager page={meta.page} pageSize={meta.page_size} total={meta.total} onPageChange={onPageChange} />
    </div>
  );
}
