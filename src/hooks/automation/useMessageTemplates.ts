import { useQuery } from "@tanstack/react-query";
import { messageTemplateService } from "@/services/message-template.service";
import { qk } from "@/lib/query-keys";
import { useAuthStore } from "@/store/auth.store";

// GET /message-templates — not capability-gated, unlike /automation/* on the
// same service (guide §6). Unpaginated, newest first.
export function useMessageTemplates() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: qk.templates,
    queryFn: messageTemplateService.list,
    staleTime: 30 * 1000,
    retry: 1,
    enabled: status === "authenticated",
  });
}
