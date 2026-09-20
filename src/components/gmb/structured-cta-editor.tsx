"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";
import { CTA_ACTION_TYPES, CTA_LABELS, ctaRequiresUrl, type CtaChoice, type PostEditorValues } from "@/lib/gmbPost";

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-input/30";

/**
 * The structured call-to-action: a button type plus, where needed, a link. It is a controlled section of
 * the POST EDITOR's single form (via `useFormContext`) — not a second form — so its values are always part
 * of the complete state that gets submitted.
 *
 *   No button / Call → no link.   Book, Order, Shop, Learn more, Sign up → a link is required.
 *
 * Moving to a type that carries no link clears `cta_url` IN THE FORM STATE (not merely hides the field), so
 * a stale link can never be submitted later. This is owner input only: nothing here is derived from the
 * free-text CTA text.
 */
export function StructuredCtaEditor({ disabled = false }: { disabled?: boolean }) {
  const {
    control,
    register,
    setValue,
    clearErrors,
    formState: { errors },
  } = useFormContext<PostEditorValues>();
  const choice = useWatch({ control, name: "cta_action_type" });
  const needsUrl = ctaRequiresUrl(choice);
  const urlError = errors.cta_url?.message;

  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-3" disabled={disabled}>
      <legend className="px-1 text-xs font-semibold">Button (optional)</legend>

      <FormField
        label="Button type"
        htmlFor="gmb-cta-type"
        error={errors.cta_action_type?.message}
        hint="A real button on your Google post. It is separate from the CTA text — Sendlo never guesses it from your text."
      >
        <Controller
          control={control}
          name="cta_action_type"
          render={({ field }) => (
            <select
              id="gmb-cta-type"
              className={SELECT_CLASS}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(e) => {
                const next = e.target.value as CtaChoice;
                field.onChange(next);
                if (!ctaRequiresUrl(next)) {
                  setValue("cta_url", "", { shouldDirty: true });
                  clearErrors("cta_url");
                }
              }}
            >
              <option value="NONE">No button</option>
              {CTA_ACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CTA_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        />
      </FormField>

      {needsUrl && (
        <FormField
          label="Button link"
          htmlFor="gmb-cta-url"
          error={urlError}
          hint="Where the button goes. Must start with http:// or https://."
        >
          <Input
            id="gmb-cta-url"
            type="text"
            inputMode="url"
            autoComplete="off"
            aria-invalid={urlError ? true : undefined}
            placeholder="https://"
            {...register("cta_url")}
          />
        </FormField>
      )}

      {choice === "CALL" && (
        <p className="text-xs text-muted-foreground">
          A Call button dials this location&apos;s phone number from Google — no link is needed.
        </p>
      )}
    </fieldset>
  );
}
