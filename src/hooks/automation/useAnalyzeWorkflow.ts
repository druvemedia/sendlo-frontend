"use client";

import { useMutation } from "@tanstack/react-query";
import { automation } from "@/api/automation";

// Caller is responsible for debouncing (300-500ms after the last edit) — see auto-reply-form.tsx.
export function useAnalyzeWorkflow() {
  return useMutation({ mutationFn: automation.analyzeWorkflow, retry: false });
}
