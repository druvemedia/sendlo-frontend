"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";

const PENDING_STATES = new Set(["CREATED", "VERIFYING", "PENDING"]);

/** Polls until the session leaves CREATED/VERIFYING/PENDING — this is the authoritative
 * confirmation of a payment, not the checkout widget's own success callback. */
export function useCheckoutSession(sessionId: string | null) {
  return useQuery({
    queryKey: ["checkoutSession", sessionId],
    queryFn: () => payment.getCheckoutSession(sessionId!),
    enabled: Boolean(sessionId),
    refetchInterval: (query) => (query.state.data && !PENDING_STATES.has(query.state.data.state) ? false : 1500),
  });
}
