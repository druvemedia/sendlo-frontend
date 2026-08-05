import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { messageTemplateService } from "@/services/message-template.service";
import { qk } from "@/lib/query-keys";

export function useCreateMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: messageTemplateService.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.success("Template created");
    },
  });
}
