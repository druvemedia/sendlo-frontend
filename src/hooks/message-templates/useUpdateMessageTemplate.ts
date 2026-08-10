"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { messageTemplates } from "@/api/message-templates";
import { qk } from "@/lib/queryKeys";
import { MessageTemplateUpdateInput } from "@/types/message-template";

export function useUpdateMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: MessageTemplateUpdateInput }) => messageTemplates.update(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(qk.messageTemplate(updated.id), updated);
      qc.invalidateQueries({ queryKey: qk.messageTemplates });
    },
  });
}
