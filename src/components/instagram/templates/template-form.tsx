"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { SubmitButton } from "@/components/shared/submit-button";
import { useCreateMessageTemplate } from "@/hooks/message-templates/useCreateMessageTemplate";
import { useUpdateMessageTemplate } from "@/hooks/message-templates/useUpdateMessageTemplate";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { ApiError } from "@/services/error";
import { getDisplayMessage } from "@/services/errorMessages";
import { MessageTemplate, MessageTemplateType } from "@/types/message-template";

// Quick-insert buttons shown in the editor. {{link}} is intentionally left out here — Sendlo has no
// UI anywhere that sets a link value for a template/automation to fill it with, so offering it would
// insert a placeholder that can never resolve to anything.
export const TEMPLATE_TOKENS: { label: string; token: string }[] = [
  { label: "Their name", token: "{{username}}" },
  { label: "What they said", token: "{{comment}}" },
  { label: "The word they used", token: "{{keyword}}" },
  { label: "Your name", token: "{{creator_name}}" },
];

// The backend's actual validation allowlist (unchanged) — {{link}} stays here even though it's not
// offered as a quick-insert button above, so a template someone already saved with {{link}} (or types
// it manually) doesn't get a false "unsupported placeholder" error that the real API wouldn't raise.
const ALLOWED_TOKENS = new Set(["username", "comment", "keyword", "link", "creator_name"]);

const TYPE_OPTIONS: { value: MessageTemplateType; label: string }[] = [
  { value: "GENERIC", label: "Generic" },
  { value: "DM", label: "DM" },
  { value: "PUBLIC_REPLY", label: "Public reply" },
];

function findUnknownTokens(content: string): string[] {
  const found = new Set<string>();
  for (const m of content.matchAll(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g)) {
    if (!ALLOWED_TOKENS.has(m[1])) found.add(m[1]);
  }
  return [...found];
}

const schema = z.object({
  name: z.string().trim().min(1, "Give this template a name").max(255, "Keep it under 255 characters"),
  type: z.enum(["GENERIC", "DM", "PUBLIC_REPLY"]),
  content: z.string().trim().min(1, "Write the template message").max(4000, "Keep it under 4,000 characters"),
});

type FormValues = z.infer<typeof schema>;

interface TemplateFormProps {
  template?: MessageTemplate;
  onSaved: () => void;
  onCancel: () => void;
}

export function TemplateForm({ template, onSaved, onCancel }: TemplateFormProps) {
  const createTemplate = useCreateMessageTemplate();
  const updateTemplate = useUpdateMessageTemplate();
  const isEdit = Boolean(template);
  const pending = createTemplate.isPending || updateTemplate.isPending;

  const {
    register,
    handleSubmit,
    watch,
    control,
    setError,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: template?.name ?? "",
      type: template?.type ?? "GENERIC",
      content: template?.content ?? "",
    },
  });

  const content = watch("content");
  const mutationError = (createTemplate.error ?? updateTemplate.error) as unknown;
  const showBanner =
    mutationError instanceof ApiError &&
    (mutationError.isUsageLimitError || !mutationError.errors.some((e) => e.field));

  function insertToken(token: string) {
    const current = getValues("content");
    setValue("content", current ? `${current} ${token}` : token, { shouldDirty: true });
  }

  function onSubmit(values: FormValues) {
    const unknown = findUnknownTokens(values.content);
    if (unknown.length > 0) {
      setError("content", { type: "manual", message: `Unsupported placeholder${unknown.length > 1 ? "s" : ""}: ${unknown.map((t) => `{{${t}}}`).join(", ")}` });
      return;
    }

    const run = isEdit
      ? updateTemplate.mutateAsync({ id: template!.id, input: values })
      : createTemplate.mutateAsync(values);

    run
      .then(() => {
        toast.success(isEdit ? "Template updated" : "Template created");
        onSaved();
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError) {
          if (!err.isUsageLimitError && err.errors.some((e) => e.field)) applyApiFieldErrors(err, setError);
          else toast.error(getDisplayMessage(err));
        }
      });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-2xl border border-primary/30 bg-card p-5" noValidate>
      {showBanner && <ErrorBanner message={getDisplayMessage(mutationError as ApiError)} />}

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <FormField label="Name" htmlFor="tpl-name" error={errors.name?.message}>
          <Input id="tpl-name" {...register("name")} placeholder="e.g. Giveaway winner DM" className="h-10 rounded-xl" />
        </FormField>
        <FormField label="Type" htmlFor="tpl-type">
          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <select
                id="tpl-type"
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className="h-10 w-full rounded-xl border border-input bg-transparent px-3 text-[14px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          />
        </FormField>
      </div>

      <FormField label="Message" htmlFor="tpl-content" error={errors.content?.message}>
        <Controller
          name="content"
          control={control}
          render={({ field }) => (
            <textarea
              {...field}
              id="tpl-content"
              rows={4}
              maxLength={4000}
              placeholder="Thanks for entering, {{username}}! We'll DM you the details now 🎉"
              className="w-full resize-none rounded-xl border border-input bg-transparent p-3 text-[14px] leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          )}
        />
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_TOKENS.map((t) => (
            <button
              key={t.token}
              type="button"
              onClick={() => insertToken(t.token)}
              className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70"
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-right text-[11px] text-muted-foreground">{content?.length ?? 0} / 4,000</p>
      </FormField>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="h-9 rounded-xl border border-border bg-card px-3.5 text-[12.5px] font-semibold text-foreground disabled:opacity-60"
        >
          Cancel
        </button>
        <SubmitButton
          state={pending ? "loading" : "idle"}
          idleLabel={isEdit ? "Save changes" : "Create template"}
          loadingLabel="Saving…"
          className="h-9 w-auto px-4 text-[12.5px]"
        />
      </div>
    </form>
  );
}
