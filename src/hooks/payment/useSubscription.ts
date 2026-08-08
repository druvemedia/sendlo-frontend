"use client";

import { useQuery } from "@tanstack/react-query";
import { payment } from "@/api/payment";
import { qk } from "@/lib/queryKeys";
import { ApiError } from "@/services/error";

/** A 404 here means "no subscription — show the pricing page," not an error, per the docs. */
export function useSubscription() {
  return useQuery({
    queryKey: qk.subscription,
    queryFn: payment.getSubscription,
    retry: (count, err) => (err as ApiError).status !== 404 && count < 1,
  });
}
