"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useCreateAutomation } from "@/hooks/automation/useCreateAutomation";
import { EMPTY_WIZARD_DATA } from "@/features/automation/components/wizard/wizard-types";
import { StepAccount } from "@/features/automation/components/wizard/step-account";
import { StepKeyword } from "@/features/automation/components/wizard/step-keyword";
import { StepMessage } from "@/features/automation/components/wizard/step-message";
import { StepDetails } from "@/features/automation/components/wizard/step-details";
import { StepReview } from "@/features/automation/components/wizard/step-review";
import { isValidRegexPattern } from "@/constants/matchTypes";
import type { AutomationCreateInput } from "@/types/automation";

const STEPS = [
  { label: "Account", component: StepAccount },
  { label: "Keyword", component: StepKeyword },
  { label: "Message", component: StepMessage },
  { label: "Details", component: StepDetails },
  { label: "Review", component: StepReview },
];

function isStepValid(step: number, data: AutomationCreateInput) {
  switch (step) {
    case 0:
      return !!data.instagram_account_id;
    case 1:
      if (data.keyword.trim().length === 0) return false;
      return data.match_type !== "REGEX" || isValidRegexPattern(data.keyword);
    case 2:
      return data.message_template.trim().length > 0;
    default:
      return true;
  }
}

export function AutomationWizard({
  initialAccountId,
  initialMediaId,
}: {
  initialAccountId?: string;
  initialMediaId?: string;
} = {}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [data, setData] = useState<AutomationCreateInput>({
    ...EMPTY_WIZARD_DATA,
    instagram_account_id: initialAccountId ?? EMPTY_WIZARD_DATA.instagram_account_id,
    instagram_media_id: initialMediaId ?? EMPTY_WIZARD_DATA.instagram_media_id,
  });
  const createAutomation = useCreateAutomation();

  const update = (patch: Partial<AutomationCreateInput>) => setData((prev) => ({ ...prev, ...patch }));
  const StepComponent = STEPS[step].component;
  const canProceed = isStepValid(step, data);
  const isLastStep = step === STEPS.length - 1;

  async function handleNext() {
    if (!canProceed) return;
    if (!isLastStep) {
      setStep((s) => s + 1);
      return;
    }
    // Land on the new automation's own detail page, not the flat list — that's
    // where "Build workflow" (public replies, hide comment, wait-for-reply,
    // buttons) actually lives, and it's easy to miss if the wizard just drops
    // the creator back on the list with no next step surfaced.
    const created = await createAutomation.mutateAsync({ ...data, link: data.link || null });
    router.push(`/dashboard/automations/${created.id}`);
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex items-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s.label} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex w-full items-center gap-2">
              <div
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                  i < step && "border-primary bg-primary text-primary-foreground",
                  i === step && "border-primary text-primary",
                  i > step && "border-border text-muted-foreground"
                )}
              >
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </div>
              {i < STEPS.length - 1 && (
                <div className={cn("h-px flex-1", i < step ? "bg-primary" : "bg-border")} />
              )}
            </div>
            <span
              className={cn(
                "hidden text-[11px] font-medium sm:block",
                i === step ? "text-foreground" : "text-muted-foreground"
              )}
            >
              {s.label}
            </span>
          </div>
        ))}
      </div>

      <Card>
        <CardContent className="min-h-[360px] py-6">
          <StepComponent data={data} update={update} />
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={() => (step === 0 ? router.push("/dashboard/automations") : setStep((s) => s - 1))}
        >
          <ArrowLeft className="size-4" />
          {step === 0 ? "Cancel" : "Back"}
        </Button>
        <Button type="button" onClick={handleNext} disabled={!canProceed || createAutomation.isPending}>
          {createAutomation.isPending && <Loader2 className="size-4 animate-spin" />}
          {isLastStep ? "Publish automation" : "Continue"}
          {!isLastStep && <ArrowRight className="size-4" />}
        </Button>
      </div>
    </div>
  );
}
