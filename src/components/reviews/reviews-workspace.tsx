"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Star, LayoutGrid, MapPin, ListChecks, FileText, MessageSquareText, Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ChannelHeader } from "@/components/shared/channel-header";
import {
  ChannelWorkspaceLayout,
  type ChannelSection,
} from "@/components/shared/channel-workspace-layout";
import { EmptyPanel } from "@/components/shared/empty-panel";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";
import { ReviewErrorState, ReviewEmptyState } from "@/components/reviews/review-states";
import { ButtonLink } from "@/components/reviews/button-link";
import { BusinessSwitcher } from "@/components/reviews/business-switcher";
import { OverviewPanel } from "@/components/reviews/overview-panel";
import { LocationsPanel } from "@/components/reviews/locations-panel";
import { ServiceToggleList } from "@/components/reviews/service-toggle-list";
import { ContextForm } from "@/components/reviews/context-form";
import { useReviewBusinesses } from "@/hooks/review/useReviewBusinesses";
import { useReviewParams, type ReviewSection } from "@/components/reviews/use-review-params";

const LAST_BUSINESS_KEY = "review:lastBusinessId";

/**
 * O-01 — the `/reviews` workspace. Uses the console's `ChannelWorkspaceLayout`
 * (no bespoke shell). All state lives in the URL query
 * (`?business=&section=&location=&campaign=`). Screens O-02…O-06, O-09 render as
 * sections / drill-downs here; the create/edit-business forms are their own
 * full-page routes.
 */
export function ReviewsWorkspace({ initialBusinessId }: { initialBusinessId?: string }) {
  const router = useRouter();
  const { business, section, buildHref, go } = useReviewParams();
  const query = useReviewBusinesses();

  const businesses = query.data ?? [];
  const wantedId = business ?? initialBusinessId;
  const selected =
    businesses.find((b) => b.id === wantedId) ??
    businesses.find((b) => b.id === readLastBusinessId()) ??
    businesses[0];

  // Keep the URL canonical (?business=…) + remember the last choice.
  useEffect(() => {
    if (!selected) return;
    try {
      window.localStorage.setItem(LAST_BUSINESS_KEY, selected.id);
    } catch {
      /* private mode */
    }
    if (business !== selected.id) go({ business: selected.id });
  }, [selected, business, go]);

  if (query.isPending) return <FullScreenSpinner />;
  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
        <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    );
  }

  if (businesses.length === 0) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-10 sm:px-7">
        <ReviewEmptyState
          icon={Star}
          title="Create your first business"
          message="A business is where your locations, campaigns, QR codes and brand context live. You can add more later."
          action={
            <ButtonLink href="/reviews/businesses/new" variant="default">
              Create business
            </ButtonLink>
          }
        />
      </div>
    );
  }

  if (!selected) return <FullScreenSpinner />;

  const header = (
    <ChannelHeader
      avatar={
        <span
          className="flex size-13 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-[0_0_0_3px_var(--accent)]"
          aria-hidden
        >
          <Star className="size-6" />
        </span>
      }
      title={
        <BusinessSwitcher
          businesses={businesses}
          selectedId={selected.id}
          hrefForBusiness={(id) => buildHref({ business: id, section: "overview" })}
        />
      }
      statusBadge={
        selected.is_active ? (
          <Badge variant="secondary" className="bg-success/15 text-success">
            Active
          </Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            Inactive
          </Badge>
        )
      }
      subtitle={selected.niche ? `${selected.niche}` : "Review Collector"}
      actions={[
        { label: "Edit business", onClick: () => router.push(`/reviews/businesses/${selected.id}/edit`) },
        { label: "New business", onClick: () => router.push("/reviews/businesses/new") },
      ]}
    />
  );

  const sections: ChannelSection[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid, content: <OverviewPanel business={selected} /> },
    { id: "locations", label: "Locations", icon: MapPin, content: <LocationsPanel businessId={selected.id} /> },
    { id: "services", label: "Services", icon: ListChecks, content: <ServiceToggleList businessId={selected.id} /> },
    { id: "context", label: "Context", icon: FileText, content: <ContextForm businessId={selected.id} /> },
    {
      id: "questionnaires",
      label: "Questionnaires",
      icon: MessageSquareText,
      content: (
        <EmptyPanel
          icon={MessageSquareText}
          title="AI questionnaires"
          message="Generating and publishing per-service AI questionnaires arrives in the next phase. Turn on services here first (Services tab)."
        />
      ),
    },
    {
      id: "inbox",
      label: "Inbox",
      icon: Inbox,
      content: (
        <EmptyPanel
          icon={Inbox}
          title="Reviews & feedback inbox"
          message="Reading the actual generated reviews and private feedback needs a backend endpoint that doesn't exist yet (BACKEND GAP-3). The at-a-glance counts are on the Overview tab."
        />
      ),
    },
  ];

  return (
    <ChannelWorkspaceLayout
      crumb="Reviews workspace"
      header={header}
      sections={sections}
      navStyle="tabs"
      defaultSectionId={section}
      onSectionChange={(id) => go({ section: id as ReviewSection })}
    />
  );
}

function readLastBusinessId(): string | null {
  try {
    return window.localStorage.getItem(LAST_BUSINESS_KEY);
  } catch {
    return null;
  }
}
