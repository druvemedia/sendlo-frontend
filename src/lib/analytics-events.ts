import { analytics } from "@/api/analytics";
import { ClientEventName } from "@/types/analytics";

/** Fire-and-forget product-usage tracking — never let a tracking call surface an error to the user
 * or block the caller, since these are explicitly non-business-critical (no idempotency key either,
 * a retry would just double-count, so we don't retry). */
export function trackEvent(eventName: ClientEventName, properties?: Record<string, unknown>) {
  analytics
    .trackEvents({ events: [{ event_name: eventName, platform: "web", properties }] })
    .catch((err) => console.error("[analytics] trackEvent failed", eventName, err));
}
