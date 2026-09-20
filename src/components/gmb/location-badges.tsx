import { Badge } from "@/components/ui/badge";
import { isLocationVerified, isProfileExpired } from "@/lib/gmbLocation";
import type { GmbLocation } from "@/types/gmb";

/** Enabled (Sendlo-owned) / verification (Google-derived) / expiry. `is_verified: null` renders
 * exactly like `false` — "Not verified" — never as verified or as a separate pending state. */
export function LocationBadges({ location }: { location: GmbLocation }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {location.enabled ? (
        <Badge variant="secondary" className="bg-success/15 text-emerald-800 dark:text-success">
          Enabled
        </Badge>
      ) : (
        <Badge variant="outline" className="text-muted-foreground">
          Not enabled
        </Badge>
      )}
      {isLocationVerified(location) ? (
        <Badge variant="secondary">Verified</Badge>
      ) : (
        <Badge variant="outline" className="text-muted-foreground">
          Not verified
        </Badge>
      )}
      {isProfileExpired(location) && (
        <Badge variant="outline" className="border-warning text-foreground">
          Profile needs refreshing
        </Badge>
      )}
    </span>
  );
}
