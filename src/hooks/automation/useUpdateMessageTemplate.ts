import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { messageTemplateService } from "@/services/message-template.service";
import { qk } from "@/lib/query-keys";
import { ApiError } from "@/lib/api/envelope";
import type { MessageTemplateUpdateInput } from "@/types/message-template";

// Same version-column optimistic-concurrency mechanism as Automation — on a
// 409, refetch and reapply rather than assuming which field collided (guide §6).
export function useUpdateMessageTemplate(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: MessageTemplateUpdateInput) => messageTemplateService.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.success("Template saved");
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error("This template was changed elsewhere — reload and try again");
        qc.invalidateQueries({ queryKey: qk.templates });
      } else {
        toast.error("Couldn't save that change");
      }
    },
  });
}
