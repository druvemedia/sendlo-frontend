"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Star, ExternalLink, Copy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FeedbackInboxItem, ReviewInboxItem } from "@/types/review";

/** Star rating — decorative icons plus a plain-text equivalent for screen readers. */
function RatingStars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="flex" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={i < rating ? "size-3.5 fill-warning text-warning" : "size-3.5 text-border"}
          />
        ))}
      </span>
      <span className="sr-only">{rating} out of 5 stars</span>
    </span>
  );
}

function IdBadge({ label, name, id }: { label: string; name?: string; id: string }) {
  return (
    <span
      className="rounded-full border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground"
      title={`${label}: ${id}`}
    >
      {name ?? `${label} ${id.slice(0, 8)}`}
    </span>
  );
}

/** Long review/feedback text: collapsed by default on mobile-hostile long
 * blocks, but never hides content the owner can't get back — "Show more"
 * always reveals the full text, never truncates permanently. */
function ExpandableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 280;
  return (
    <div className="min-w-0">
      <p className={expanded || !long ? "whitespace-pre-wrap break-words text-sm text-foreground" : "line-clamp-4 whitespace-pre-wrap break-words text-sm text-foreground"}>
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 text-xs font-medium text-primary hover:underline"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

export function ReviewInboxList({
  items,
  locationNameFor,
  campaignNameFor,
}: {
  items: ReviewInboxItem[];
  locationNameFor: (id: string) => string | undefined;
  campaignNameFor: (id: string) => string | undefined;
}) {
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const text = item.edited_text ?? item.generated_text;
        return (
          <li key={item.id} className="rounded-xl border border-border bg-card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <RatingStars rating={item.rating} />
                <IdBadge label="Campaign" id={item.campaign_id} name={campaignNameFor(item.campaign_id)} />
                <IdBadge label="Location" id={item.location_id} name={locationNameFor(item.location_id)} />
                {item.edited_text && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    Edited by customer
                  </Badge>
                )}
              </div>
              <time
                dateTime={item.created_at}
                title={new Date(item.created_at).toLocaleString()}
                className="text-[11px] text-muted-foreground"
              >
                {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
              </time>
            </div>

            <div className="mt-2.5">
              {text ? (
                <ExpandableText text={text} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {item.generation_status === "FAILED"
                    ? "AI review generation failed for this session."
                    : "No review text generated yet."}
                </p>
              )}
            </div>

            {item.services_selected.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                {item.services_selected.map((s) => (
                  <span key={s.service_id} className="rounded-full border border-border px-1.5 py-0.5">
                    {s.name}
                  </span>
                ))}
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Copy className="size-3" aria-hidden="true" />
                {item.google_redirect.copied ? "Copied" : "Not copied"}
              </span>
              <span className="inline-flex items-center gap-1">
                <ExternalLink className="size-3" aria-hidden="true" />
                {item.google_redirect.redirected ? "Sent to Google" : "Not sent to Google"}
              </span>
              <span>{item.submission_status.replaceAll("_", " ").toLowerCase()}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function FeedbackInboxList({
  items,
  locationNameFor,
  campaignNameFor,
}: {
  items: FeedbackInboxItem[];
  locationNameFor: (id: string) => string | undefined;
  campaignNameFor: (id: string) => string | undefined;
}) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-xl border border-border bg-card p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <RatingStars rating={item.rating} />
              <IdBadge label="Campaign" id={item.campaign_id} name={campaignNameFor(item.campaign_id)} />
              <IdBadge label="Location" id={item.location_id} name={locationNameFor(item.location_id)} />
              <Badge variant="outline" className="text-[10px] text-warning">
                Private
              </Badge>
            </div>
            <time
              dateTime={item.created_at}
              title={new Date(item.created_at).toLocaleString()}
              className="text-[11px] text-muted-foreground"
            >
              {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
            </time>
          </div>
          <div className="mt-2.5">
            <ExpandableText text={item.feedback_text} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function InboxPager({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const hasPrev = page > 1;
  const hasNext = end < total;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 pt-1">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {total === 0 ? "0 results" : `${start}–${end} of ${total}`}
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={!hasPrev} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="outline" disabled={!hasNext} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}
