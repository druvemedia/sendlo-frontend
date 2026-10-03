"use client";

import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { StructuredCtaEditor } from "@/components/gmb/structured-cta-editor";
import { useUpdateGmbPost, useUpdateGmbPostOnGoogle } from "@/hooks/gmb/useGmbPosts";
import { gmbLiveActionMessage, gmbErrorMessage } from "@/lib/gmbErrors";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import {
  POST_CTA_TEXT_MAX,
  POST_TITLE_MAX,
  buildPostUpdate,
  postEditorSchema,
  postToEditorValues,
  postToLiveEditorValues,
  type PostEditorValues,
} from "@/lib/gmbPost";
import type { GmbPost } from "@/types/gmb";

const FIELDS = ["title", "body", "cta_text", "cta_action_type", "cta_url"] as const;

/**
 * Owner edit of a Local Post. `PUT /gmb/posts/{id}` REPLACES every editable field, so this form owns the
 * COMPLETE intended state — title, body, CTA text and the structured CTA — and every save rebuilds a fresh,
 * full payload from the live form values (never "what changed", never a fetch-and-merge). A field the owner
 * emptied goes out as an explicit `null`; nothing is ever `undefined`.
 *
 * It starts from the owner's edits (`edited_*`), else the generated originals — never the frozen
 * `approved_*` snapshot. Saving unchanged content is allowed (it is how a PUBLISH_UNKNOWN / PUBLISHED post
 * begins a new version), but always as an explicit click. Typed text survives any failed save.
 *
 * GMB-12H-1 `mode="google-update"`: the same complete form, but it starts from what is live on Google (the
 * approved snapshot) and submits to `POST /gmb/posts/{id}/google-update` — approving that content and
 * changing the existing Google post in place. Nothing changes in Sendlo unless Google confirms.
 */
export function PostEditor({
  post,
  notice,
  mode = "edit",
  onDone,
  onCancel,
}: {
  post: GmbPost;
  notice?: string;
  mode?: "edit" | "google-update";
  onDone: () => void;
  onCancel: () => void;
}) {
  const live = mode === "google-update";
  const edit = useUpdateGmbPost(post.id);
  const googleUpdate = useUpdateGmbPostOnGoogle(post.id);
  const save = live ? googleUpdate : edit;
  const [bannerError, setBannerError] = useState<unknown>(null);
  const methods = useForm<PostEditorValues>({
    resolver: zodResolver(postEditorSchema),
    defaultValues: live ? postToLiveEditorValues(post) : postToEditorValues(post),
  });
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = methods;

  async function onSubmit(values: PostEditorValues) {
    setBannerError(null);
    try {
      await save.mutateAsync(buildPostUpdate(values));
      onDone();
    } catch (err) {
      if (!applyGmbFieldErrors(err, setError, FIELDS)) setBannerError(err);
    }
  }

  const bodyLength = watch("body").trim().length;
  const id = (name: string) => `gmb-post-${name}-${post.id}`;

  return (
    <FormProvider {...methods}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
        {bannerError != null && (
          <ErrorBanner message={live ? gmbLiveActionMessage(bannerError) : gmbErrorMessage(bannerError)} />
        )}

        <FormField label="Title" htmlFor={id("title")} error={errors.title?.message} hint={`Optional. Up to ${POST_TITLE_MAX} characters.`}>
          <Input id={id("title")} autoComplete="off" {...register("title")} />
        </FormField>

        <FormField
          label="Post text"
          htmlFor={id("body")}
          error={errors.body?.message}
          hint={`${bodyLength} characters`}
        >
          <Textarea id={id("body")} rows={7} {...register("body")} />
        </FormField>

        <FormField
          label="CTA text"
          htmlFor={id("cta-text")}
          error={errors.cta_text?.message}
          hint={`Optional. Up to ${POST_CTA_TEXT_MAX} characters. Free text — separate from the button below.`}
        >
          <Input id={id("cta-text")} autoComplete="off" {...register("cta_text")} />
        </FormField>

        <StructuredCtaEditor disabled={save.isPending} />

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={save.isPending}>
            {live ? (save.isPending ? "Updating on Google…" : "Update on Google") : save.isPending ? "Saving…" : "Save edit"}
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
