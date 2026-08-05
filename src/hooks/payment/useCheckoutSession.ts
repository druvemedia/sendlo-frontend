import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { paymentService } from "@/services/payment.service";
import { qk } from "@/lib/query-keys";

const TERMINAL_STATES = new Set(["PAID", "FAILED", "EXPIRED", "CANCELLED"]);

// GET /checkout/session/{id} — the endpoint the post-checkout success/failure
// screen is built on. Polls every 1.5s until state leaves
// CREATED/PENDING/VERIFYING (guide §05 "GET /checkout/session/{id}"). Never
// trust the Razorpay widget's own handler callback as proof of payment —
// only a terminal state here is authoritative.
export function useCheckoutSession(sessionId: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: qk.checkoutSession(sessionId),
    queryFn: () => paymentService.getCheckoutSession(sessionId),
    enabled: !!sessionId,
    refetchInterval: (q) => {
      const state = q.state.data?.state;
      return state && TERMINAL_STATES.has(state) ? false : 1500;
    },
  });

  // Once the purchase actually settles, the billing portal's other views are
  // stale — refresh them rather than making the user navigate away and back.
  useEffect(() => {
    if (query.data && TERMINAL_STATES.has(query.data.state)) {
      qc.invalidateQueries({ queryKey: qk.subscription });
      qc.invalidateQueries({ queryKey: qk.billingStatus });
      qc.invalidateQueries({ queryKey: qk.currentPlan });
      qc.invalidateQueries({ queryKey: qk.payments });
    }
  }, [query.data, qc]);

  return query;
}
