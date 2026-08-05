"use client";

import { ChevronDown, ChevronUp, MessageSquareText, MousePointerClick, Send, Trash2, Timer } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { SendDmConfig } from "@/features/automation/components/workflow/step-config/send-dm-config";
import { PublicReplyConfig } from "@/features/automation/components/workflow/step-config/public-reply-config";
import { HideCommentConfig } from "@/features/automation/components/workflow/step-config/hide-comment-config";
import { WaitForMessageConfig } from "@/features/automation/components/workflow/step-config/wait-for-message-config";
import { STEP_TYPE_LABEL, type BuilderStep } from "@/features/automation/components/workflow/builder-types";
import type {
  BuilderOptions,
  PublicReplyStepConfig,
  SendDmStepConfig,
  StepConfig,
  WaitForMessageStepConfig,
  WorkflowAnalyzeError,
} from "@/types/workflow";

const STEP_ICON = {
  SEND_DM: Send,
  PUBLIC_REPLY: MessageSquareText,
  HIDE_COMMENT: MousePointerClick,
  WAIT_FOR_MESSAGE: Timer,
} as const;

export function WorkflowStepCard({
  step,
  index,
  total,
  errors,
  builderOptions,
  onChange,
  onRemove,
  onMove,
}: {
  step: BuilderStep;
  index: number;
  total: number;
  errors: WorkflowAnalyzeError[];
  builderOptions: BuilderOptions | undefined;
  onChange: (patch: Partial<BuilderStep>) => void;
  onRemove: () => void;
  onMove: (direction: "up" | "down") => void;
}) {
  const Icon = STEP_ICON[step.step_type];
  const stepErrors = errors.filter((e) => e.step === index);
  const fieldError = (field: string) => stepErrors.find((e) => e.field === field)?.message;
  const genericErrors = stepErrors.filter((e) => !["message_template", "buttons", "interaction_types", "timeout_hours"].includes(e.field));

  return (
    <Card className={stepErrors.length > 0 ? "border-destructive/40" : undefined}>
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent">
          <Icon className="size-4 text-accent-foreground" />
        </div>
        <div className="flex flex-1 items-center gap-2">
          <span className="text-sm font-semibold">{STEP_TYPE_LABEL[step.step_type]}</span>
          {!step.is_active && <Badge variant="outline">Skipped</Badge>}
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-xs" disabled={index === 0} onClick={() => onMove("up")}>
            <ChevronUp className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={index === total - 1}
            onClick={() => onMove("down")}
          >
            <ChevronDown className="size-3.5" />
          </Button>
          <Switch checked={step.is_active} onCheckedChange={(checked) => onChange({ is_active: checked })} />
          <Button type="button" variant="ghost" size="icon-xs" onClick={onRemove}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {step.step_type === "SEND_DM" && (
          <SendDmConfig
            config={step.config as SendDmStepConfig}
            onChange={(config: StepConfig) => onChange({ config })}
            builderOptions={builderOptions}
            fieldError={fieldError}
          />
        )}
        {step.step_type === "PUBLIC_REPLY" && (
          <PublicReplyConfig
            config={step.config as PublicReplyStepConfig}
            onChange={(config: StepConfig) => onChange({ config })}
            builderOptions={builderOptions}
            fieldError={fieldError}
          />
        )}
        {step.step_type === "HIDE_COMMENT" && <HideCommentConfig />}
        {step.step_type === "WAIT_FOR_MESSAGE" && (
          <WaitForMessageConfig
            config={step.config as WaitForMessageStepConfig}
            onChange={(config: StepConfig) => onChange({ config })}
            builderOptions={builderOptions}
            fieldError={fieldError}
          />
        )}
        {genericErrors.map((e, i) => (
          <p key={i} className="mt-2 text-xs text-destructive">{e.message}</p>
        ))}
      </CardContent>
    </Card>
  );
}
