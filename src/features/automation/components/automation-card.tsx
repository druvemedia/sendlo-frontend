import Link from "next/link";
import { Clock, Images, Layers, Link2, Workflow as WorkflowIcon } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { MATCH_TYPE_LABELS } from "@/constants/matchTypes";
import type { Automation } from "@/types/automation";

export function AutomationCard({ automation, username }: { automation: Automation; username?: string }) {
  return (
    <Link href={`/dashboard/automations/${automation.id}`}>
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardHeader className="flex-row items-start justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <h3 className="font-heading text-sm font-semibold">{automation.keyword}</h3>
              {automation.media_scope === "SPECIFIC_MEDIA" && (
                <span title="Scoped to one post">
                  <Images className="size-3.5 shrink-0 text-muted-foreground" />
                </span>
              )}
              {automation.workflow_id && (
                <span title={`Workflow v${automation.workflow_version}`}>
                  <WorkflowIcon className="size-3.5 shrink-0 text-primary" />
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{username ? `@${username}` : "Instagram account"}</p>
          </div>
          <StatusBadge status={automation.enabled ? "active" : "paused"} />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Badge variant="outline" className="w-fit">
            {MATCH_TYPE_LABELS[automation.match_type]}
          </Badge>
          <p className="line-clamp-2 text-xs text-muted-foreground">{automation.message_template}</p>
          <div className="grid grid-cols-3 gap-2 border-t border-border pt-3">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1 text-muted-foreground">
                <Layers className="size-3" />
                <span className="text-[11px]">Priority</span>
              </div>
              <span className="text-sm font-semibold">{automation.priority}</span>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1 text-muted-foreground">
                <Clock className="size-3" />
                <span className="text-[11px]">Cooldown</span>
              </div>
              <span className="text-sm font-semibold">{automation.cooldown_seconds}s</span>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1 text-muted-foreground">
                <Link2 className="size-3" />
                <span className="text-[11px]">Link</span>
              </div>
              <span className="text-sm font-semibold">{automation.link ? "Yes" : "—"}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
