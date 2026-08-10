"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { messageTemplates } from "@/api/message-templates";
import { qk } from "@/lib/queryKeys";
import { MessageTemplateCreateInput } from "@/types/message-template";

export function useCreateMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: MessageTemplateCreateInput) => messageTemplates.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.messageTemplates }),
  });
}
