"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { messageTemplates } from "@/api/message-templates";
import { qk } from "@/lib/queryKeys";

export function useDeleteMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => messageTemplates.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.messageTemplates }),
  });
}
