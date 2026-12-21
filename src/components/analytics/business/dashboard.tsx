"use client";

import { format, formatDistanceToNowStrict, parseISO } from "date-fns";
import { useEffect, useRef } from "react";
import { ButtonLink } from "@/components/reviews/button-link";
import { Button } from "@/components/ui/button";
import { useAnalyticsLocations } from "@/hooks/analytics/useBusinessAnalytics";
import { trackEvent } from "@/lib/analytics-events";
import { rangeProblem, shortDate } from "@/lib/businessAnalytics";
import { cn } from "@/lib/utils";
import type { AnalyticsLocation, AnalyticsLocations } from "@/types/businessAnalytics";
import { DashboardFilters } from "./filters";
import { EmptyState, Notice, SectionSkeleton } from "./parts";
import { CompareSection } from "./section-compare";
import { GoogleSection } from "./section-google";
import { AutomationSection, EngagementSection } from "./section-instagram";
import { OverviewSection } from "./section-overview";
import { PostsSection } from "./section-posts";
import { QrSection } from "./section-qr";
import { ReviewsSection } from "./section-reviews";
import type { SectionProps } from "./section-types";
import { DASHBOARD_SECTIONS, useDashboardParams, type DashboardChange, type DashboardSection } from "./use-dashboard-params";

const NEEDS_GOOGLE: ReadonlySet<DashboardSection> = new Set(["google", "reviews", "posts"]);
/** Sections with figures from Google; the others are Sendlo's or Instagram's and complete without a Google connection. */
const SHOWS_GOOGLE: ReadonlySet<DashboardSection> = new Set(["overview", "google", "reviews", "compare"]);
/** Sections that show Google's own profile figures: impressions, customer actions and search terms. */
const SHOWS_PROFILE_FIGURES: ReadonlySet<DashboardSection> = new Set(["overview", "google", "compare"]);

/** How recent Google's figures are and, over several locations, how many of them they cover. */
function Freshness({ chosen }: { chosen: AnalyticsLocation[] }) {
  const ready = chosen.filter((l) => l.performance.data_through);
  if (ready.length === 0) return null;
  const through = ready.map((l) => l.performance.data_through!).sort()[0];
  const synced = ready.map((l) => l.performance.synced_at).filter((s): s is string => s !== null).sort()[0];
  return (
    <p className="text-[12.5px] text-muted-foreground">
      Google data through {shortDate(through)}
      {synced && `, updated ${formatDistanceToNowStrict(parseISO(synced), { addSuffix: true })}`}
      {chosen.length > 1 && `, ${ready.length} of ${chosen.length} locations`}. Google reports with a delay of a few days.
    </p>
  );
}

function ConnectionNotice({ data, chosen }: { data: AnalyticsLocations; chosen: AnalyticsLocation[] }) {
  const lost = chosen.filter((l) => l.connection === "reconnect_required");
  if (lost.length > 0)
    return (
      <Notice
        tone="attention"
        title={`Reconnect Google for ${lost.length === 1 ? (lost[0].name ?? "this location") : `${lost.length} locations`}`}
        action={<ButtonLink href="/gmb?section=connection">Reconnect</ButtonLink>}
      >
        {lost.length < chosen.length
          ? "Until then, new figures for it are missing from the totals below."
          : "Sendlo no longer has access, so there are no current Google figures."}
      </Notice>
    );
  if (data.google_performance_enabled && chosen.length > 0 && chosen.every((l) => l.performance.state === "not_synced_yet"))
    return <Notice title="Getting your figures from Google">The first sync is on its way. Reviews and posts are already here.</Notice>;
  return null;
}

/** Sendlo doesn't fetch Google's profile figures yet. Said once, instead of an empty card for every figure. */
function ProfileFiguresOff() {
  return (
    <Notice title="Google profile figures aren’t switched on yet">
      Impressions, calls, directions, website clicks and search terms from Google will appear here once they are. Your reviews,
      posts and QR campaigns are up to date.
    </Notice>
  );
}

function GoogleSetup({ data }: { data: AnalyticsLocations }) {
  if (data.accounts.total === 0)
    return (
      <EmptyState title="Connect your Google Business Profile" href="/gmb?section=connection" cta="Connect Google">
        {data.google_performance_enabled
          ? "See how often customers find you on Search and Maps, call you, ask for directions and leave reviews."
          : "See your Google reviews and posts next to the rest of your figures."}
      </EmptyState>
    );
  return (
    <EmptyState title="Turn on a location" href="/gmb?section=locations" cta="Choose locations">
      Google is connected, but no location is turned on in Sendlo yet.
    </EmptyState>
  );
}

function SectionNav({ section, onSelect }: { section: DashboardSection; onSelect: (next: DashboardChange) => void }) {
  const strip = useRef<HTMLElement>(null);
  useEffect(() => {
    // On a phone the strip scrolls sideways; a section opened from a link must not be hidden in it. Only the strip
    // moves, never the page.
    const nav = strip.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active) nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.clientWidth) / 2;
  }, [section]);
  return (
    <nav ref={strip} aria-label="Analytics sections" className="relative -mx-5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max min-w-full gap-1 border-b border-border">
        {DASHBOARD_SECTIONS.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              aria-current={s.id === section ? "page" : undefined}
              onClick={() => onSelect({ section: s.id })}
              className={cn(
                "-mb-px min-h-11 border-b-2 px-3 text-[13.5px] font-medium whitespace-nowrap outline-none transition-colors focus-visible:bg-secondary",
                s.id === section ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const SECTIONS: Record<DashboardSection, (props: SectionProps) => React.ReactNode> = {
  overview: OverviewSection,
  google: GoogleSection,
  reviews: ReviewsSection,
  posts: PostsSection,
  qr: QrSection,
  engagement: EngagementSection,
  automation: AutomationSection,
  compare: CompareSection,
};

/** `/analytics`: Google, reviews, posts, QR, Instagram and automation in one place, each figure with its source. */
export function BusinessDashboard() {
  const { section, location: wanted, range, buildHref, go } = useDashboardParams();
  const query = useAnalyticsLocations();

  useEffect(() => trackEvent("analytics_page_opened"), []);

  function change(next: DashboardChange) {
    if (next.period) trackEvent("filter_used", { filter: "period", value: next.period });
    go(next);
  }

  const locations = query.data?.locations ?? [];
  // An id from an old link that isn't among the owner's locations falls back to all of them.
  const location = locations.some((l) => l.id === wanted) ? wanted : undefined;
  const chosen = location ? locations.filter((l) => l.id === location) : locations;
  const hasGoogle = locations.length > 0;
  // Only an answer that says so switches them off; without an answer the sections report their own errors.
  const googleFiguresOn = query.data?.google_performance_enabled !== false;
  const ready = !rangeProblem(range, format(new Date(), "yyyy-MM-dd"));
  const Section = SECTIONS[section];

  return (
    <div className="mx-auto max-w-[1180px] px-5 pb-16 pt-6 sm:px-7">
      <h1 className="text-[24px] font-semibold tracking-tight">Analytics</h1>
      <p className="mt-1 text-[13.5px] text-muted-foreground">How customers find you, and what they do next.</p>

      <div className="mt-5 space-y-3">
        <DashboardFilters locations={locations} location={location} range={range} onChange={change} />
        <Freshness chosen={chosen} />
      </div>
      <div className="mt-4">
        <SectionNav section={section} onSelect={change} />
      </div>

      <div className="mt-5 space-y-5">
        {query.isPending ? (
          <SectionSkeleton />
        ) : (
          <>
            {query.isError && (
              <Notice
                tone="attention"
                title="Your Google locations couldn't be loaded"
                action={
                  <Button variant="outline" size="sm" onClick={() => query.refetch()}>
                    Try again
                  </Button>
                }
              >
                Google figures, reviews and posts are missing until this works again.
              </Notice>
            )}
            {query.data && SHOWS_GOOGLE.has(section) && <ConnectionNotice data={query.data} chosen={chosen} />}
            {hasGoogle && !googleFiguresOn && SHOWS_PROFILE_FIGURES.has(section) && <ProfileFiguresOff />}
            {query.data && !hasGoogle && (section === "overview" || NEEDS_GOOGLE.has(section)) && <GoogleSetup data={query.data} />}
            {ready && (hasGoogle || !NEEDS_GOOGLE.has(section)) && (section !== "google" || googleFiguresOn) && (
              <Section
                key={section}
                range={range}
                location={location}
                locations={locations}
                hasGoogle={hasGoogle}
                googleFiguresOn={googleFiguresOn}
                buildHref={buildHref}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
