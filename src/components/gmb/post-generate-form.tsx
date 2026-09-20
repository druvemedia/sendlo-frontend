"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { useGenerateGmbPost } from "@/hooks/gmb/useGmbPosts";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import { POST_TYPE_LABELS, buildGenerateInput, postGenerateSchema, type PostGenerateValues } from "@/lib/gmbPost";
import type { GmbPost, GmbPostType } from "@/types/gmb";

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-input/30";

const FIELDS = ["post_type", "topic", "details", "cta_text", "offer_details", "event_details"] as const;

/**
 * Asks the AI for a Local Post draft. Nothing is published: a generated post starts as an editable
 * draft. OFFER and EVENT need their own description (required, non-empty after trimming); those texts are
 * hints for the AI only — Sendlo can't publish OFFER/EVENT posts, and this form doesn't imply otherwise.
 * The backend stays the authority on validation.
 */
export function PostGenerateForm({
  locationId,
  onGenerated,
  onCancel,
}: {
  locationId: string;
  onGenerated: (post: GmbPost) => void;
  onCancel: () => void;
}) {
  const generate = useGenerateGmbPost(locationId);
  const [bannerError, setBannerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    watch,
    formState: { errors },
  } = useForm<PostGenerateValues>({
    resolver: zodResolver(postGenerateSchema),
    defaultValues: { post_type: "UPDATE", topic: "", details: "", cta_text: "", offer_details: "", event_details: "" },
  });

  const type = watch("post_type");
  const typeRegistration = register("post_type");

  async function onSubmit(values: PostGenerateValues) {
    setBannerError(null);
    try {
      const post = await generate.mutateAsync(buildGenerateInput(values));
      onGenerated(post);
    } catch (err) {
      if (!applyGmbFieldErrors(err, setError, FIELDS)) setBannerError(err);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-2xl border border-border bg-card p-4" noValidate>
      <div>
        <h3 className="text-[13px] font-semibold">Generate a post</h3>
        <p className="text-[11px] text-muted-foreground">
          The AI writes a draft for you to review. Nothing goes to Google until you approve and publish it.
        </p>
      </div>

      {bannerError != null && <ErrorBanner message={gmbErrorMessage(bannerError)} />}

      <FormField label="Post type" htmlFor="gmb-gen-type" error={errors.post_type?.message}>
        <select
          id="gmb-gen-type"
          className={SELECT_CLASS}
          {...typeRegistration}
          onChange={(e) => {
            typeRegistration.onChange(e);
            // Only the field for the chosen type is sent, so drop the other's text now rather than carry it.
            const next = e.target.value as GmbPostType;
            if (next !== "OFFER") setValue("offer_details", "");
            if (next !== "EVENT") setValue("event_details", "");
            clearErrors(["offer_details", "event_details"]);
          }}
        >
          {(Object.keys(POST_TYPE_LABELS) as GmbPostType[]).map((t) => (
            <option key={t} value={t}>
              {POST_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </FormField>

      {(type === "OFFER" || type === "EVENT") && (
        <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
          {POST_TYPE_LABELS[type]} posts can be drafted, edited and approved here, but Sendlo can&apos;t publish them to
          Google yet.
        </p>
      )}

      <FormField label="Topic" htmlFor="gmb-gen-topic" error={errors.topic?.message} hint="Optional. What is this post about?">
        <Input id="gmb-gen-topic" autoComplete="off" {...register("topic")} />
      </FormField>

      <FormField label="Details" htmlFor="gmb-gen-details" error={errors.details?.message} hint="Optional. Anything the AI should mention.">
        <Textarea id="gmb-gen-details" rows={3} {...register("details")} />
      </FormField>

      {type === "OFFER" && (
        <FormField label="Offer details" htmlFor="gmb-gen-offer" error={errors.offer_details?.message} hint="Required for an Offer.">
          <Textarea id="gmb-gen-offer" rows={3} aria-invalid={errors.offer_details ? true : undefined} {...register("offer_details")} />
        </FormField>
      )}

      {type === "EVENT" && (
        <FormField label="Event details" htmlFor="gmb-gen-event" error={errors.event_details?.message} hint="Required for an Event.">
          <Textarea id="gmb-gen-event" rows={3} aria-invalid={errors.event_details ? true : undefined} {...register("event_details")} />
        </FormField>
      )}

      <FormField label="CTA text" htmlFor="gmb-gen-cta" error={errors.cta_text?.message} hint="Optional. Free text, e.g. “Try it today”.">
        <Input id="gmb-gen-cta" autoComplete="off" {...register("cta_text")} />
      </FormField>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={generate.isPending}>
          <Sparkles className="size-3.5" aria-hidden="true" />
          {generate.isPending ? "Generating…" : "Generate post"}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={generate.isPending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
