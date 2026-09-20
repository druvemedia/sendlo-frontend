"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { useUpdateGmbReply } from "@/hooks/gmb/useGmbReply";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import { replyErrorMessage } from "@/lib/gmbReply";

// The contract only guarantees `min_length=1` here; the service also enforces a minimum length, a
// maximum (configurable server-side) and no control characters. Those aren't duplicated — a rejection
// comes back as a 422 and is shown, so the backend stays the authority.
const schema = z.object({
  reply_text: z.string().trim().min(1, "Write a reply before saving."),
});
type Values = z.infer<typeof schema>;

/**
 * Owner edit of the reply draft. Saving is allowed even when the text is unchanged: re-saving the same
 * text is the sanctioned way out of CONFLICT / PUBLISH_FAILED (contract §14) — but it is always an
 * explicit click, never done on the user's behalf. The typed text survives any failed save.
 */
export function ReplyEditor({
  reviewId,
  initialText,
  notice,
  onDone,
  onCancel,
}: {
  reviewId: string;
  initialText: string;
  notice?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const save = useUpdateGmbReply(reviewId);
  const [bannerError, setBannerError] = useState<unknown>(null);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    watch,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { reply_text: initialText } });

  useEffect(() => setFocus("reply_text"), [setFocus]);

  async function onSubmit(values: Values) {
    setBannerError(null);
    try {
      await save.mutateAsync(values.reply_text);
      onDone();
    } catch (err) {
      if (!applyGmbFieldErrors(err, setError, ["reply_text"])) setBannerError(err);
    }
  }

  const length = watch("reply_text").length;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
      {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
      {bannerError != null && <ErrorBanner message={replyErrorMessage(bannerError)} />}
      <FormField
        label="Reply text"
        htmlFor={`gmb-reply-text-${reviewId}`}
        error={errors.reply_text?.message}
        hint={`${length} characters`}
      >
        <Textarea id={`gmb-reply-text-${reviewId}`} rows={6} {...register("reply_text")} />
      </FormField>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save edit"}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
