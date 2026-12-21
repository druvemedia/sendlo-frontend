import type { AnalyticsLocation, AnalyticsRange } from "@/types/businessAnalytics";
import type { DashboardChange } from "./use-dashboard-params";

export interface SectionProps {
  range: AnalyticsRange;
  /** The chosen Google location; undefined: all of them. */
  location: string | undefined;
  locations: AnalyticsLocation[];
  /** The owner has at least one enabled Google location. Without one only Sendlo's and Instagram's figures exist. */
  hasGoogle: boolean;
  /** Google's own profile figures (impressions, customer actions, search terms) are switched on in Sendlo. While they
   *  aren't, none are asked for or shown; Google reviews and posts are. */
  googleFiguresOn: boolean;
  buildHref: (next: DashboardChange) => string;
}
