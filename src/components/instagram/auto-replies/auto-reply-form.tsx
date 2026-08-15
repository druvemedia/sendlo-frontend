"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChevronDown, Loader2, Reply, Send, EyeOff /*, UserPlus */ } from "lucide-react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { CapabilityErrorPanel } from "@/components/shared/capability-error-panel";
import { SubmitButton, type SubmitState } from "@/components/shared/submit-button";
import { VerifyPhoneDialog } from "@/components/instagram/verify-phone-dialog";
import { ButtonEditor, ButtonValue } from "./button-editor";
import { MediaPicker } from "./media-picker";
import { IgPreview } from "./ig-preview";
import { TemplatePicker } from "./template-picker";
import { useCreateAutomation } from "@/hooks/automation/useCreateAutomation";
import { useUpdateAutomation } from "@/hooks/automation/useUpdateAutomation";
import { usePublishWorkflow } from "@/hooks/automation/usePublishWorkflow";
import { useWorkflow } from "@/hooks/automation/useWorkflow";
import { useMessageTemplates } from "@/hooks/message-templates/useMessageTemplates";
import { useConnectInstagram } from "@/hooks/instagram/useConnectInstagram";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { Automation, MatchType } from "@/types/automation";
import { FollowGateStepConfig, PublicReplyStepConfig, SendDmStepConfig, WorkflowButton, WorkflowStepInput, WorkflowStepResponse } from "@/types/workflow";
import { cn } from "@/lib/utils";

type MessageSource = "text" | "template";

type SimpleMatchType = Exclude<MatchType, "REGEX">;

const MATCH_OPTIONS: { value: SimpleMatchType; label: string }[] = [
  { value: "CONTAINS", label: "contains" },
  { value: "EXACT", label: "is exactly" },
  { value: "STARTS_WITH", label: "starts with" },
  { value: "ENDS_WITH", label: "ends with" },
  { value: "ANY_COMMENT", label: "is any comment" },
];

const PLACEHOLDER_TOKENS: { label: string; token: string }[] = [
  { label: "Their name", token: "{{username}}" },
  { label: "What they said", token: "{{comment}}" },
  { label: "The word they used", token: "{{keyword}}" },
];

/** A public reply is a comment posted under the original one — Instagram's own convention there is
 * to @-mention who you're replying to, unlike a DM where a bare name reads naturally on its own. */
const PUBLIC_REPLY_TOKENS: { label: string; token: string }[] = [
  { label: "Their name", token: "@{{username}}" },
  { label: "What they said", token: "{{comment}}" },
  { label: "The word they used", token: "{{keyword}}" },
];

const TIMEOUT_OPTIONS = [1, 24, 72, 168];

const schema = z
  .object({
    keyword: z.string().trim().max(100, "Keep it under 100 characters"),
    match_type: z.enum(["CONTAINS", "EXACT", "STARTS_WITH", "ENDS_WITH", "ANY_COMMENT"]),
    message_template: z.string().trim().max(4000, "Keep it under 4,000 characters"),
    followupMessage: z.string().trim().max(4000, "Keep it under 4,000 characters"),
    followupTimeoutHours: z.number(),
    publicReplyMessage: z.string().trim().max(2200, "Keep it under 2,200 characters"),
    followGatePromptMessage: z.string().trim().max(4000, "Keep it under 4,000 characters"),
    followGateRetryMessage: z.string().trim().max(4000, "Keep it under 4,000 characters"),
    followGateUnavailableMessage: z.string().trim().max(4000, "Keep it under 4,000 characters"),
    followGateMaxRetries: z.number().int().min(1).max(10),
    followGateTimeoutHours: z.number().int().min(1),
    cooldown_seconds: z.number().int().min(0),
    max_triggers_per_user: z.string(),
    priority: z.number().int(),
    dry_run: z.boolean(),
  })
  // keyword is required for every match type except ANY_COMMENT, which the backend defaults to
  // "Any comment" when omitted — see docs/frontend-integration/03-data-models-and-types.md § ANY_COMMENT.
  .refine((data) => data.match_type === "ANY_COMMENT" || data.keyword.length > 0, {
    message: "Enter a word or phrase to match",
    path: ["keyword"],
  });

type FormValues = z.infer<typeof schema>;

function slugifyPayload(title: string, index: number) {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${slug || "action"}_${index}`;
}

function toWorkflowButtons(buttons: ButtonValue[]): WorkflowButton[] | undefined {
  if (!buttons.length) return undefined;
  return buttons.map((b, i) =>
    b.kind === "LINK"
      ? { type: "web_url" as const, title: b.title.trim(), url: b.url.trim() }
      : { type: "postback" as const, title: b.title.trim(), payload: slugifyPayload(b.title, i) }
  );
}

function fromWorkflowButtons(buttons?: WorkflowButton[]): ButtonValue[] {
  if (!buttons?.length) return [];
  return buttons.map((b) => ({
    id: crypto.randomUUID(),
    title: b.title,
    kind: b.type === "web_url" ? "LINK" : "REPLY",
    url: b.url ?? "",
  }));
}

function validateButtons(buttons: ButtonValue[]): string | null {
  const titles = new Set<string>();
  for (const b of buttons) {
    if (!b.title.trim()) return "Every button needs a label";
    if (b.title.length > 20) return "Button labels must be 20 characters or fewer";
    if (titles.has(b.title.trim().toLowerCase())) return "Button labels must be unique";
    titles.add(b.title.trim().toLowerCase());
    if (b.kind === "LINK" && !/^https:\/\/.+/.test(b.url.trim())) return "Link buttons need a link starting with https://";
  }
  return null;
}

/** Best-effort: scans a published workflow's steps by type rather than assuming strict position,
 * so it still degrades gracefully if a workflow was ever shaped differently than this editor
 * would produce. Matches the fixed order this form itself publishes: DM → [Wait → DM] →
 * [Public Reply] → [Hide Comment]. */
function parseWorkflowSteps(steps: WorkflowStepResponse[]) {
  const sendDmSteps = steps.filter((s): s is WorkflowStepResponse & { config: SendDmStepConfig } => s.step_type === "SEND_DM");
  const waitStep = steps.find((s) => s.step_type === "WAIT_FOR_MESSAGE");
  const publicReplyStep = steps.find(
    (s): s is WorkflowStepResponse & { config: PublicReplyStepConfig } => s.step_type === "PUBLIC_REPLY"
  );
  const hideStep = steps.find((s) => s.step_type === "HIDE_COMMENT");
  const followGateStep = steps.find(
    (s): s is WorkflowStepResponse & { config: FollowGateStepConfig } => s.step_type === "FOLLOW_GATE"
  );

  const base = sendDmSteps[0];
  const followup = sendDmSteps[1];

  const publicReplyConfig = publicReplyStep?.config;
  const followGateConfig = followGateStep?.config;

  return {
    baseSource: (base?.config.template_id ? "template" : "text") as MessageSource,
    baseMessage: base?.config.message_template ?? "",
    baseTemplateId: base?.config.template_id ?? null,
    baseButtons: fromWorkflowButtons(base?.config.buttons),
    followupEnabled: Boolean(waitStep && followup),
    followupSource: (followup?.config.template_id ? "template" : "text") as MessageSource,
    followupMessage: followup?.config.message_template ?? "",
    followupTemplateId: followup?.config.template_id ?? null,
    followupButtons: fromWorkflowButtons(followup?.config.buttons),
    followupTimeoutHours:
      waitStep?.step_type === "WAIT_FOR_MESSAGE" && "timeout_hours" in waitStep.config
        ? (waitStep.config.timeout_hours ?? 24)
        : 24,
    publicReplyEnabled: Boolean(publicReplyStep),
    publicReplySource: (publicReplyConfig?.template_id ? "template" : "text") as MessageSource,
    publicReplyMessage: publicReplyConfig?.message_template ?? "",
    publicReplyTemplateId: publicReplyConfig?.template_id ?? null,
    hideEnabled: Boolean(hideStep),
    followGateEnabled: Boolean(followGateStep),
    followGatePromptMessage: followGateConfig?.prompt_message_template ?? "",
    followGateRetryMessage: followGateConfig?.retry_message_template ?? "",
    followGateUnavailableMessage: followGateConfig?.unavailable_message_template ?? "",
    followGateMaxRetries: followGateConfig?.max_retries ?? 5,
    followGateTimeoutHours: followGateConfig?.timeout_hours ?? 24,
  };
}

interface AutoReplyFormProps {
  mode: "create" | "edit";
  instagramAccountId: string;
  automation?: Automation;
}

export function AutoReplyForm({ mode, instagramAccountId, automation }: AutoReplyFormProps) {
  const router = useRouter();
  const createAutomation = useCreateAutomation();
  const updateAutomation = useUpdateAutomation();
  const publishWorkflow = usePublishWorkflow();
  const workflowQuery = useWorkflow(mode === "edit" ? automation?.id : undefined);
  const connect = useConnectInstagram();

  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [hydrated, setHydrated] = useState(mode === "create");
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);

  const [mediaScope, setMediaScope] = useState<"ALL" | "ONE">(automation?.media_scope === "SPECIFIC_MEDIA" ? "ONE" : "ALL");
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(automation?.instagram_media_id ?? null);
  const [baseButtons, setBaseButtons] = useState<ButtonValue[]>([]);
  const [baseSource, setBaseSource] = useState<MessageSource>("text");
  const [baseTemplateId, setBaseTemplateId] = useState<string | null>(null);
  const [followupButtons, setFollowupButtons] = useState<ButtonValue[]>([]);
  const [followupEnabled, setFollowupEnabled] = useState(false);
  const [followupSource, setFollowupSource] = useState<MessageSource>("text");
  const [followupTemplateId, setFollowupTemplateId] = useState<string | null>(null);
  const [publicReplyEnabled, setPublicReplyEnabled] = useState(false);
  const [publicReplySource, setPublicReplySource] = useState<MessageSource>("text");
  const [publicReplyTemplateId, setPublicReplyTemplateId] = useState<string | null>(null);
  const [hideEnabled, setHideEnabled] = useState(false);
  const [followGateEnabled, _setFollowGateEnabled] = useState(false);
  const [buttonError, setButtonError] = useState<string | null>(null);

  const { data: templates } = useMessageTemplates();

  const {
    register,
    handleSubmit,
    watch,
    control,
    setError,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      keyword: automation?.keyword ?? "",
      match_type: automation?.match_type && automation.match_type !== "REGEX" ? automation.match_type : "CONTAINS",
      message_template: automation?.message_template ?? "",
      followupMessage: "",
      followupTimeoutHours: 24,
      publicReplyMessage: "",
      followGatePromptMessage: "",
      followGateRetryMessage: "",
      followGateUnavailableMessage: "",
      followGateMaxRetries: 5,
      followGateTimeoutHours: 24,
      cooldown_seconds: automation?.cooldown_seconds ?? 0,
      max_triggers_per_user: automation?.max_triggers_per_user != null ? String(automation.max_triggers_per_user) : "",
      priority: automation?.priority ?? 0,
      dry_run: automation?.dry_run ?? false,
    },
  });

  // Once the existing workflow (if any) resolves, hydrate the toggle/step state to match it —
  // a 404 just means "legacy message only," not an error.
  useEffect(() => {
    if (mode !== "edit" || hydrated) return;
    if (workflowQuery.isPending) return;

    if (workflowQuery.data) {
      const parsed = parseWorkflowSteps(workflowQuery.data.steps);
      reset((prev) => ({
        ...prev,
        message_template: parsed.baseMessage || prev.message_template,
        followupMessage: parsed.followupMessage,
        followupTimeoutHours: parsed.followupTimeoutHours,
        publicReplyMessage: parsed.publicReplyMessage,
        followGatePromptMessage: parsed.followGatePromptMessage,
        followGateRetryMessage: parsed.followGateRetryMessage,
        followGateUnavailableMessage: parsed.followGateUnavailableMessage,
        followGateMaxRetries: parsed.followGateMaxRetries,
        followGateTimeoutHours: parsed.followGateTimeoutHours,
      }));
      setBaseButtons(parsed.baseButtons);
      setBaseSource(parsed.baseSource);
      setBaseTemplateId(parsed.baseTemplateId);
      setFollowupButtons(parsed.followupButtons);
      setFollowupEnabled(parsed.followupEnabled);
      setFollowupSource(parsed.followupSource);
      setFollowupTemplateId(parsed.followupTemplateId);
      setPublicReplyEnabled(parsed.publicReplyEnabled);
      setPublicReplySource(parsed.publicReplySource);
      setPublicReplyTemplateId(parsed.publicReplyTemplateId);
      setHideEnabled(parsed.hideEnabled);
      // setFollowGateEnabled(parsed.followGateEnabled);
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, hydrated, workflowQuery.isPending, workflowQuery.data]);

  const keyword = watch("keyword");
  const matchType = watch("match_type");
  const baseMessage = watch("message_template");
  const followupMessage = watch("followupMessage");
  const followupTimeoutHours = watch("followupTimeoutHours");
  const publicReplyMessage = watch("publicReplyMessage");
  const followGatePromptMessage = watch("followGatePromptMessage");

  const baseTemplateContent = templates?.find((t) => t.id === baseTemplateId)?.content ?? "";
  const followupTemplateContent = templates?.find((t) => t.id === followupTemplateId)?.content ?? "";
  const publicReplyTemplateContent = templates?.find((t) => t.id === publicReplyTemplateId)?.content ?? "";
  const resolvedBaseMessage = baseSource === "template" ? baseTemplateContent : baseMessage;
  const resolvedFollowupMessage = followupSource === "template" ? followupTemplateContent : followupMessage;
  const resolvedPublicReplyMessage = publicReplySource === "template" ? publicReplyTemplateContent : publicReplyMessage;

  function insertToken(field: "message_template" | "followupMessage" | "publicReplyMessage", token: string) {
    const current = getValues(field);
    setValue(field, current ? `${current} ${token}` : token, { shouldDirty: true });
  }

  function substitute(text: string) {
    return text
      .replaceAll("{{username}}", "jordan.k")
      .replaceAll("{{comment}}", "Do you have this in blue?")
      .replaceAll("{{keyword}}", keyword || "…");
  }

  const mutationError = (createAutomation.error ?? updateAutomation.error) as unknown;
  const workflowError = publishWorkflow.error as unknown;
  const mutationApiError = mutationError instanceof ApiError ? mutationError : null;
  const workflowApiError = workflowError instanceof ApiError ? workflowError : null;
  const activeApiError = mutationApiError ?? workflowApiError;
  const isDuplicate = mutationApiError?.status === 409;
  // Workflow-publish errors are keyed by step_order, not by a form field name — always show the
  // banner for those rather than risk silently mapping a step error onto the wrong field. A
  // capability-gate 403 (no `field` at all) and a plan-limit 403 (`field` set to a metric name that
  // isn't a real form field, e.g. "automations") must also always hit the banner/interstitial, never
  // the field-error path — otherwise they silently no-op via setError() on a field this form doesn't have.
  const showBanner = Boolean(
    workflowApiError ||
      (mutationApiError &&
        !isDuplicate &&
        (mutationApiError.isUsageLimitError || mutationApiError.isCapabilityError || !mutationApiError.errors.some((e) => e.field)))
  );

  function onSubmit(values: FormValues, enabled: boolean) {
    setButtonError(null);

    if (mediaScope === "ONE" && !selectedMediaId) {
      toast.error("Select a post first, or switch back to All my posts.");
      return;
    }
    if (baseSource === "template" ? !baseTemplateId : !values.message_template.trim()) {
      if (baseSource === "template") toast.error("Choose a template for the message.");
      else setError("message_template", { type: "manual", message: "Write the reply message" });
      return;
    }
    const baseBtnErr = validateButtons(baseButtons);
    if (baseBtnErr) {
      setButtonError(baseBtnErr);
      return;
    }
    if (followupEnabled) {
      if (followupSource === "template" ? !followupTemplateId : !values.followupMessage.trim()) {
        if (followupSource === "template") toast.error("Choose a template for the follow-up message.");
        else setError("followupMessage", { type: "manual", message: "Write the follow-up message" });
        return;
      }
      const followupBtnErr = validateButtons(followupButtons);
      if (followupBtnErr) {
        setButtonError(followupBtnErr);
        return;
      }
    }
    if (publicReplyEnabled && (publicReplySource === "template" ? !publicReplyTemplateId : !values.publicReplyMessage.trim())) {
      if (publicReplySource === "template") toast.error("Choose a template for the public reply.");
      else setError("publicReplyMessage", { type: "manual", message: "Write the public reply" });
      return;
    }
    if (
      followGateEnabled &&
      (!values.followGatePromptMessage.trim() || !values.followGateRetryMessage.trim() || !values.followGateUnavailableMessage.trim())
    ) {
      toast.error("Fill in all three Follow Gate messages.");
      return;
    }

    setSubmitState("loading");

    // Automation.message_template has no template_id field of its own (see docs) — when the base
    // message comes from a template, this legacy field gets a literal copy of the template's
    // current content, while the accompanying SEND_DM step below keeps a live template_id
    // reference so future sends stay in sync with edits to the template.
    const basePayload = {
      // Omitted (not "") when ANY_COMMENT is chosen with no keyword typed — the backend defaults it
      // to "Any comment" itself; keyword is required for every other match type.
      keyword: values.match_type === "ANY_COMMENT" && !values.keyword.trim() ? undefined : values.keyword,
      match_type: values.match_type,
      message_template: baseSource === "template" ? baseTemplateContent : values.message_template,
      instagram_media_id: mediaScope === "ONE" ? selectedMediaId : null,
      priority: values.priority,
      cooldown_seconds: values.cooldown_seconds,
      max_triggers_per_user: values.max_triggers_per_user ? Number(values.max_triggers_per_user) : null,
      dry_run: values.dry_run,
    };

    const needsWorkflow =
      baseSource === "template" || baseButtons.length > 0 || followupEnabled || publicReplyEnabled || hideEnabled || followGateEnabled;
    let steps: WorkflowStepInput[] = [];
    if (needsWorkflow) {
      let order = 0;
      steps = [
        {
          step_order: order++,
          step_type: "SEND_DM",
          config:
            baseSource === "template"
              ? { template_id: baseTemplateId!, buttons: toWorkflowButtons(baseButtons) }
              : { message_template: values.message_template, buttons: toWorkflowButtons(baseButtons) },
        },
      ];
      // Gates the rest of the flow on following first — runs right after the initial DM and before
      // any follow-up/public-reply/hide-comment step, so nothing else fires until they follow.
      if (followGateEnabled) {
        steps.push({
          step_order: order++,
          step_type: "FOLLOW_GATE",
          config: {
            prompt_message_template: values.followGatePromptMessage,
            retry_message_template: values.followGateRetryMessage,
            unavailable_message_template: values.followGateUnavailableMessage,
            max_retries: values.followGateMaxRetries,
            timeout_hours: values.followGateTimeoutHours,
          },
        });
      }
      if (followupEnabled) {
        steps.push({
          step_order: order++,
          step_type: "WAIT_FOR_MESSAGE",
          config: { interaction_types: ["MESSAGE", "POSTBACK"], timeout_hours: values.followupTimeoutHours },
        });
        steps.push({
          step_order: order++,
          step_type: "SEND_DM",
          config:
            followupSource === "template"
              ? { template_id: followupTemplateId!, buttons: toWorkflowButtons(followupButtons) }
              : { message_template: values.followupMessage, buttons: toWorkflowButtons(followupButtons) },
        });
      }
      if (publicReplyEnabled) {
        steps.push({
          step_order: order++,
          step_type: "PUBLIC_REPLY",
          config: publicReplySource === "template" ? { template_id: publicReplyTemplateId! } : { message_template: values.publicReplyMessage },
        });
      }
      if (hideEnabled) {
        steps.push({ step_order: order++, step_type: "HIDE_COMMENT", config: {} });
      }
    }

    async function run() {
      const id =
        mode === "create"
          ? (await createAutomation.mutateAsync({ instagram_account_id: instagramAccountId, ...basePayload })).id
          : automation!.id;

      if (mode === "edit") {
        await updateAutomation.mutateAsync({ id, input: { ...basePayload, enabled } });
      } else if (!enabled) {
        await updateAutomation.mutateAsync({ id, input: { enabled: false } });
      }

      if (needsWorkflow) {
        await publishWorkflow.mutateAsync({ automationId: id, input: { steps } });
      }

      setSubmitState("success");
      toast.success(
        mode === "create"
          ? needsWorkflow
            ? "Auto Reply created — flow published"
            : "Auto Reply created"
          : needsWorkflow
            ? "Auto Reply updated — flow published"
            : "Auto Reply updated"
      );
      setTimeout(() => router.push("/instagram?section=autoreplies"), 500);
    }

    run().catch((err: unknown) => {
      setSubmitState("idle");
      // Only map field errors from the automation create/update call — a workflow-publish failure is
      // keyed by step_order, a capability-gate 403 has no field, and a plan-limit 403's `field` names a
      // metric this form has no matching input for. All three surface via the banner instead.
      if (err instanceof ApiError && !publishWorkflow.error && !err.isUsageLimitError && !err.isCapabilityError) {
        applyApiFieldErrors(err, setError);
      }
    });
  }

  function handleConnect() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  if (mode === "edit" && !hydrated) {
    return <Loader2 className="size-5 animate-spin text-muted-foreground" />;
  }

  return (
    <>
    <form
      onSubmit={handleSubmit((v) => onSubmit(v, true))}
      className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start"
      noValidate
    >
      <div className="space-y-4">
        {isDuplicate && <ErrorBanner message="You already have an Auto Reply for this exact phrase on this account." />}
        {showBanner && activeApiError && (
          activeApiError.isCapabilityError ? (
            <CapabilityErrorPanel
              error={activeApiError}
              onVerifyPhone={() => setPhoneDialogOpen(true)}
              onConnectInstagram={handleConnect}
              connectPending={connect.isPending}
            />
          ) : activeApiError.isUsageLimitError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/5 p-4">
              <p className="text-[12.5px] text-warning">{getDisplayMessage(activeApiError)}</p>
              <Button type="button" size="sm" className="shrink-0 rounded-lg" render={<Link href="/billing?tab=plans" />}>
                Upgrade
              </Button>
            </div>
          ) : (
            <ErrorBanner message={getDisplayMessage(activeApiError)} />
          )
        )}

        {/* Trigger */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-3 text-[13px] font-semibold">When someone comments and…</p>
          <div className="flex flex-wrap items-center gap-2">
            <Controller
              name="match_type"
              control={control}
              render={({ field }) => (
                <select
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  aria-label="Match type"
                  className="h-11 rounded-xl border border-input bg-transparent px-3 text-[14px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {MATCH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            />
            {matchType !== "ANY_COMMENT" && (
              <Input {...register("keyword")} placeholder="e.g. giveaway" aria-label="Keyword or phrase" className="h-11 max-w-[240px] flex-1 rounded-xl" />
            )}
          </div>
          {errors.keyword && <p className="mt-1.5 text-xs text-destructive">{errors.keyword.message}</p>}
          {matchType === "ANY_COMMENT" && (
            <p className="mt-1.5 text-[11.5px] text-muted-foreground">
              Matches every comment — give keyword-based rules a higher priority if you want them to run instead.
            </p>
          )}
        </section>

        {/* Applies to */}
        <MediaPicker
          accountId={instagramAccountId}
          scope={mediaScope}
          onScopeChange={setMediaScope}
          selectedMediaId={selectedMediaId}
          onSelect={(m) => setSelectedMediaId(m.platform_media_id)}
        />

        {/* Base message */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <p className="mb-3 text-[13px] font-semibold">Send this message</p>
          <SourceToggle value={baseSource} onChange={setBaseSource} />
          {baseSource === "template" ? (
            <div className="mt-2">
              <TemplatePicker allowedTypes={["DM", "GENERIC"]} value={baseTemplateId} onChange={setBaseTemplateId} />
            </div>
          ) : (
            <>
              <Controller
                name="message_template"
                control={control}
                render={({ field }) => (
                  <textarea
                    {...field}
                    rows={3}
                    placeholder="Thanks for entering — we'll DM you the details now 🎉"
                    className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                )}
              />
              {errors.message_template && <p className="mt-1.5 text-xs text-destructive">{errors.message_template.message}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PLACEHOLDER_TOKENS.map((t) => (
                  <button
                    key={t.token}
                    type="button"
                    onClick={() => insertToken("message_template", t.token)}
                    className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </>
          )}

          <ButtonEditor value={baseButtons} onChange={setBaseButtons} />
        </section>

        {/* Follow Gate (Temporarily commented out until backend fix) */}
        {/*
        <OptCard
          icon={<UserPlus className="size-4" />}
          title="Require a follow (Beta)"
          subtitle="They must follow you before this continues"
          on={followGateEnabled}
          onToggle={() => setFollowGateEnabled((v) => !v)}
        >
          <p className="mb-3 text-[11.5px] text-muted-foreground">
            Sends a DM asking them to follow, with two buttons Instagram generates for you
            (&ldquo;Visit Profile&rdquo; / &ldquo;I&apos;m Following&rdquo;) — checked against Instagram&apos;s
            real follow status. Reliability of this check is still being confirmed — don&apos;t promise
            it&apos;s guaranteed.
          </p>

          <p className="mb-2 text-[12.5px] font-semibold">Ask them to follow</p>
          <Controller
            name="followGatePromptMessage"
            control={control}
            render={({ field }) => (
              <textarea {...field} rows={2} placeholder="Follow us to unlock this! 🔒" className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
            )}
          />
          {errors.followGatePromptMessage && <p className="mt-1.5 text-xs text-destructive">{errors.followGatePromptMessage.message}</p>}

          <p className="mt-3 mb-2 text-[12.5px] font-semibold">If they haven&apos;t followed yet</p>
          <Controller
            name="followGateRetryMessage"
            control={control}
            render={({ field }) => (
              <textarea {...field} rows={2} placeholder="Still don't see it — try following again?" className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
            )}
          />
          {errors.followGateRetryMessage && <p className="mt-1.5 text-xs text-destructive">{errors.followGateRetryMessage.message}</p>}

          <p className="mt-3 mb-2 text-[12.5px] font-semibold">If we can&apos;t confirm either way</p>
          <Controller
            name="followGateUnavailableMessage"
            control={control}
            render={({ field }) => (
              <textarea {...field} rows={2} placeholder="We couldn't confirm — reach out if you need help!" className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
            )}
          />
          {errors.followGateUnavailableMessage && <p className="mt-1.5 text-xs text-destructive">{errors.followGateUnavailableMessage.message}</p>}

          <div className="mt-3.5 grid grid-cols-2 gap-3">
            <FormField label="Max retries" htmlFor="followGateMaxRetries" hint="1–10">
              <Input id="followGateMaxRetries" type="number" min={1} max={10} className="h-10 rounded-xl" {...register("followGateMaxRetries", { valueAsNumber: true })} />
            </FormField>
            <FormField label="Give up after (hours)" htmlFor="followGateTimeoutHours">
              <Input id="followGateTimeoutHours" type="number" min={1} className="h-10 rounded-xl" {...register("followGateTimeoutHours", { valueAsNumber: true })} />
            </FormField>
          </div>
        </OptCard>
        */}

        {/* Follow-up */}
        <OptCard
          icon={<Send className="size-4" />}
          title="Follow-up message"
          subtitle="Send another message if they reply"
          on={followupEnabled}
          onToggle={() => setFollowupEnabled((v) => !v)}
        >
          <SourceToggle value={followupSource} onChange={setFollowupSource} />
          {followupSource === "template" ? (
            <div className="mt-2">
              <TemplatePicker allowedTypes={["DM", "GENERIC"]} value={followupTemplateId} onChange={setFollowupTemplateId} />
            </div>
          ) : (
            <>
              <Controller
                name="followupMessage"
                control={control}
                render={({ field }) => (
                  <textarea {...field} rows={2} placeholder="Want 20% off your first order? Tap below 👇" className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
                )}
              />
              {errors.followupMessage && <p className="mt-1.5 text-xs text-destructive">{errors.followupMessage.message}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PLACEHOLDER_TOKENS.map((t) => (
                  <button
                    key={t.token}
                    type="button"
                    onClick={() => insertToken("followupMessage", t.token)}
                    className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <ButtonEditor value={followupButtons} onChange={setFollowupButtons} />
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
            <span>Only send this if they reply within</span>
            <Controller
              name="followupTimeoutHours"
              control={control}
              render={({ field }) => (
                <select
                  value={field.value}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                  className="h-9 rounded-lg border border-input bg-transparent px-2 text-[12.5px] outline-none"
                >
                  {TIMEOUT_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h < 24 ? `${h} hour${h === 1 ? "" : "s"}` : `${h / 24} day${h / 24 === 1 ? "" : "s"}`}
                    </option>
                  ))}
                </select>
              )}
            />
          </div>
        </OptCard>

        {/* Public reply */}
        <OptCard
          icon={<Reply className="size-4" />}
          title="Also reply publicly"
          subtitle="Post a reply under their comment, visible to everyone"
          on={publicReplyEnabled}
          onToggle={() => setPublicReplyEnabled((v) => !v)}
        >
          <SourceToggle value={publicReplySource} onChange={setPublicReplySource} />
          {publicReplySource === "template" ? (
            <div className="mt-2">
              <TemplatePicker allowedTypes={["PUBLIC_REPLY", "GENERIC"]} value={publicReplyTemplateId} onChange={setPublicReplyTemplateId} />
            </div>
          ) : (
            <>
              <Controller
                name="publicReplyMessage"
                control={control}
                render={({ field }) => (
                  <textarea {...field} rows={2} maxLength={2200} placeholder="Thanks for joining — check your DMs! 💌" className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />
                )}
              />
              {errors.publicReplyMessage && <p className="mt-1.5 text-xs text-destructive">{errors.publicReplyMessage.message}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PUBLIC_REPLY_TOKENS.map((t) => (
                  <button
                    key={t.token}
                    type="button"
                    onClick={() => insertToken("publicReplyMessage", t.token)}
                    className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-right text-[11px] text-muted-foreground">{publicReplyMessage.length} / 2,200</p>
            </>
          )}
          <p className="mt-2 text-[11.5px] text-muted-foreground">No buttons here — Instagram doesn&apos;t allow them on public replies.</p>
        </OptCard>

        {/* Hide comment */}
        <OptCard
          icon={<EyeOff className="size-4" />}
          title="Hide their comment"
          subtitle="Remove it from public view after you've replied"
          on={hideEnabled}
          onToggle={() => setHideEnabled((v) => !v)}
        >
          <p className="text-[11.5px] text-muted-foreground">
            {hideEnabled && followupEnabled
              ? "If they don't reply in time, this still runs right after."
              : "Nothing else to set up. Their comment stays visible until this runs."}
          </p>
        </OptCard>

        {buttonError && <ErrorBanner message={buttonError} />}

        {/* Advanced */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <button type="button" onClick={() => setAdvancedOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
            <span className="text-[13px] font-semibold">Advanced settings</span>
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", advancedOpen && "rotate-180")} />
          </button>
          {advancedOpen && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField label="Wait before replying (seconds)" htmlFor="cooldown_seconds" hint="0 = reply immediately">
                <Input id="cooldown_seconds" type="number" min={0} className="h-10 rounded-xl" {...register("cooldown_seconds", { valueAsNumber: true })} />
              </FormField>
              <FormField label="Max replies per customer" htmlFor="max_triggers_per_user" hint="Leave blank for unlimited">
                <Input id="max_triggers_per_user" type="number" min={1} placeholder="Unlimited" className="h-10 rounded-xl" {...register("max_triggers_per_user")} />
              </FormField>
              <FormField label="Priority" htmlFor="priority" hint="Higher runs first when multiple rules match">
                <Input id="priority" type="number" className="h-10 rounded-xl" {...register("priority", { valueAsNumber: true })} />
              </FormField>
              <label className="flex items-center gap-2.5 self-end pb-2 text-sm">
                <input type="checkbox" {...register("dry_run")} className="size-4 rounded border-input" />
                Test mode — log matches but don&apos;t send
              </label>
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2 pb-1">
          <p className="mr-auto text-[11.5px] text-muted-foreground">
            Changes apply right away — anyone already mid-conversation won&apos;t be interrupted.
          </p>
          <div className="flex items-center gap-1.5">
            <SubmitButton state={submitState} idleLabel="Save & turn on" loadingLabel="Saving…" className="h-9 w-auto px-4 text-[12.5px]" />
            <button
              type="button"
              disabled={submitState !== "idle"}
              onClick={handleSubmit((v) => onSubmit(v, false))}
              className="h-9 rounded-xl border border-border bg-card px-3.5 text-[12.5px] font-semibold text-foreground disabled:opacity-60"
            >
              Save, keep off
            </button>
          </div>
        </div>
      </div>

      <div className="lg:sticky lg:top-[81px]">
        <IgPreview
          baseMessage={substitute(resolvedBaseMessage)}
          baseButtons={baseButtons}
          followGateEnabled={followGateEnabled}
          followGatePromptMessage={substitute(followGatePromptMessage)}
          followupEnabled={followupEnabled}
          followupMessage={substitute(resolvedFollowupMessage)}
          followupButtons={followupButtons}
          followupTimeoutHours={followupTimeoutHours}
          publicReplyEnabled={publicReplyEnabled}
          publicReplyMessage={substitute(resolvedPublicReplyMessage)}
          hideEnabled={hideEnabled}
        />
      </div>
    </form>
    <VerifyPhoneDialog open={phoneDialogOpen} onClose={() => setPhoneDialogOpen(false)} />
    </>
  );
}

function SourceToggle({ value, onChange }: { value: MessageSource; onChange: (v: MessageSource) => void }) {
  return (
    <div className="mb-2 inline-flex rounded-lg border border-border bg-secondary p-0.5 text-[11.5px] font-medium">
      <button
        type="button"
        onClick={() => onChange("text")}
        className={cn("rounded-md px-2.5 py-1 transition-colors", value === "text" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
      >
        Write it
      </button>
      <button
        type="button"
        onClick={() => onChange("template")}
        className={cn("rounded-md px-2.5 py-1 transition-colors", value === "template" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
      >
        Use a template
      </button>
    </div>
  );
}

function OptCard({
  icon,
  title,
  subtitle,
  on,
  onToggle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  on: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 transition-colors", on ? "border-primary/35" : "border-border")}>
      <div className="flex cursor-pointer items-center gap-3" onClick={onToggle}>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[11px]", on ? "bg-accent text-primary" : "bg-secondary text-muted-foreground")}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold">{title}</p>
          <p className="text-[11.5px] text-muted-foreground">{subtitle}</p>
        </div>
        <span
          role="switch"
          aria-checked={on}
          className={cn("relative h-5 w-8.5 shrink-0 rounded-full border transition-colors", on ? "border-primary bg-primary" : "border-input bg-secondary")}
        >
          <span className={cn("absolute top-0.5 size-3.5 rounded-full bg-white transition-all", on ? "left-4" : "left-0.5")} />
        </span>
      </div>
      {on && <div className="mt-4 border-t border-border pt-4">{children}</div>}
    </section>
  );
}
