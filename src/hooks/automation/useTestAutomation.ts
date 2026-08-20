"use client";

import { useMutation } from "@tanstack/react-query";
import { automation } from "@/api/automation";

export function useTestAutomation() {
  return useMutation({ mutationFn: automation.testAutomation, retry: false });
}
