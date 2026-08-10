"use client";

import { useQuery } from "@tanstack/react-query";
import { messageTemplates } from "@/api/message-templates";
import { qk } from "@/lib/queryKeys";

export function useMessageTemplates() {
  return useQuery({ queryKey: qk.messageTemplates, queryFn: messageTemplates.list, staleTime: 30_000 });
}
