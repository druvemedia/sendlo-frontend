"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FlaskConical, Loader2, Plus, Workflow as WorkflowIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { WorkflowStepCard } from "@/features/automation/components/workflow/workflow-step-card";
import { TestAutomationDialog } from "@/features/automation/components/workflow/test-automation-dialog";
import {
  STEP_TYPE_LABEL,
  fromWorkflowSteps,
  newBuilderStep,
  toWorkflowInput,
  type BuilderStep,
} from "@/features/automation/components/workflow/builder-types";
import { useBuilderOptions } from "@/hooks/automation/useBuilderOptions";
import { useWorkflow } from "@/hooks/automation/useWorkflow";
import { useAnalyzeWorkflow } from "@/hooks/automation/useAnalyzeWorkflow";
import { usePublishWorkflow } from "@/hooks/automation/usePublishWorkflow";
import type { StepType } from "@/types/workflow";

const ANALYZE_DEBOUNCE_MS = 400;

export function WorkflowBuilder({
  automationId,
  instagramAccountId,
}: {
  automationId: string;
  instagramAccountId: string;
}) {
  const { data: builderOptions, isLoading: optionsLoading } = useBuilderOptions();
  const { data: existingWorkflow, isLoading: workflowLoading, isNotFound } = useWorkflow(automationId);
  const analyze = useAnalyzeWorkflow();
  const publish = usePublishWorkflow(automationId);

  const [steps, setSteps] = useState<BuilderStep[] | null>(null);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const initialized = useRef(false);

  // Seed local editor state once, from the existing published workflow if
  // there is one, otherwise empty. Never re-seed after the creator starts
  // editing (that would clobber unsaved changes on an unrelated refetch).
  useEffect(() => {
    if (initialized.current) return;
    if (workflowLoading) return;
    initialized.current = true;
    setSteps(existingWorkflow ? fromWorkflowSteps(existingWorkflow.steps) : []);
  }, [workflowLoading, existingWorkflow]);

  // Debounced live validation — the builder's "preview" check, never a
  // substitute for the publish endpoint's own identical validation.
  useEffect(() => {
    if (steps === null) return;
    const timer = setTimeout(() => {
      analyze.mutate({ steps: toWorkflowInput(steps) });
    }, ANALYZE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally re-runs only on steps change, analyze mutate identity is stable enough here
  }, [steps]);

  if (optionsLoading || workflowLoading || steps === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-32 w-full rounded-lg" />
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
    );
  }

  const errors = analyze.data?.errors ?? [];
  const warnings = analyze.data?.warnings ?? [];
  const canPublish = steps.length > 0 && errors.length === 0 && !publish.isPending;

  function updateStep(index: number, patch: Partial<BuilderStep>) {
    setSteps((prev) => prev!.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }
  function removeStep(index: number) {
    setSteps((prev) => prev!.filter((_, i) => i !== index));
  }
  function moveStep(index: number, direction: "up" | "down") {
    setSteps((prev) => {
      const next = prev!.slice();
      const target = direction === "up" ? index - 1 : index + 1;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  function addStep(stepType: StepType) {
    setSteps((prev) => [...(prev ?? []), newBuilderStep(stepType)]);
  }

  function doPublish() {
    setConfirmPublishOpen(false);
    publish.mutate({ steps: toWorkflowInput(steps!) });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <WorkflowIcon className="size-4" />
          {isNotFound
            ? "No workflow published yet — this automation runs on its legacy single message."
            : `Published — version ${existingWorkflow?.version}`}
        </div>
        <Button variant="outline" size="sm" onClick={() => setTestOpen(true)}>
          <FlaskConical className="size-3.5" />
          Test
        </Button>
      </div>

      {steps.length === 0 && (
        <EmptyState
          icon={WorkflowIcon}
          title="No steps yet"
          description="Add a step to build a multi-step DM flow — send a message, wait for a reply, and more."
        />
      )}

      {steps.map((step, i) => (
        <WorkflowStepCard
          key={step.key}
          step={step}
          index={i}
          total={steps.length}
          errors={errors}
          builderOptions={builderOptions}
          onChange={(patch) => updateStep(i, patch)}
          onRemove={() => removeStep(i)}
          onMove={(dir) => moveStep(i, dir)}
        />
      ))}

      {warnings.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {w.message}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Select value="" onValueChange={(v) => addStep(v as StepType)}>
          <SelectTrigger className="w-48">
            <Plus className="size-3.5" />
            <SelectValue placeholder="Add a step" />
          </SelectTrigger>
          <SelectContent>
            {(builderOptions?.step_types ?? []).map((t) => (
              <SelectItem key={t} value={t}>{STEP_TYPE_LABEL[t]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          {errors.length > 0 && <Badge variant="destructive">{errors.length} issue{errors.length > 1 ? "s" : ""}</Badge>}
          <Button
            onClick={() => (existingWorkflow ? setConfirmPublishOpen(true) : doPublish())}
            disabled={!canPublish}
          >
            {publish.isPending && <Loader2 className="size-4 animate-spin" />}
            Publish workflow
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmPublishOpen} onOpenChange={setConfirmPublishOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish a new version?</AlertDialogTitle>
            <AlertDialogDescription>
              This creates version {(existingWorkflow?.version ?? 0) + 1}. Conversations already in
              progress keep running on the version they started with — this only affects new matches
              from now on.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doPublish}>Publish</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TestAutomationDialog open={testOpen} onOpenChange={setTestOpen} instagramAccountId={instagramAccountId} />
    </div>
  );
}
