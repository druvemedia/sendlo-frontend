"use client";

import { useMutation } from "@tanstack/react-query";
import { payment } from "@/api/payment";

export function useManualRenew() {
  return useMutation({
    mutationFn: payment.manualRenew,
  });
}
