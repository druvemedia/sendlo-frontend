import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { messageTemplateService } from "@/services/message-template.service";
import { qk } from "@/lib/query-keys";

export function useDeleteMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => messageTemplateService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.templates });
      toast.success("Template deleted");
    },
    onError: () => toast.error("Couldn't delete this template"),
  });
}
