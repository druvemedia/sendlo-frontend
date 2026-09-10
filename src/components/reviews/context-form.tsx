"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { formatDistanceToNow } from "date-fns";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FormField } from "@/components/shared/form-field";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { applyApiFieldErrors } from "@/lib/formErrors";
import { ApiError } from "@/services/error";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import {
  useActivateContextVersion,
  useBusinessContext,
  useSaveBusinessContext,
} from "@/hooks/review/useReviewContext";
import type { BusinessContextContent, BusinessContextVersionResponse } from "@/types/review";

const schema = z.object({
  brand_tone: z.string().trim().max(255).optional().or(z.literal("")),
  language: z.string().trim().max(16).optional().or(z.literal("")),
  services: z.string().max(8000).optional().or(z.literal("")),
  products: z.string().max(8000).optional().or(z.literal("")),
  areas_served: z.string().max(8000).optional().or(z.literal("")),
  emphasize: z.string().max(8000).optional().or(z.literal("")),
  avoid: z.string().max(8000).optional().or(z.literal("")),
  seo_keywords: z.string().max(8000).optional().or(z.literal("")),
  preferred_terminology: z.string().max(8000).optional().or(z.literal("")),
  review_writing_preferences: z.string().trim().max(8000, "Keep this under 8000 characters").optional().or(z.literal("")),
  additional_instructions: z.string().trim().max(8000, "Keep this under 8000 characters").optional().or(z.literal("")),
});
type Values = z.infer<typeof schema>;

const linesToArray = (s: string): string[] | undefined => {
  const arr = s.split("\n").map((x) => x.trim()).filter(Boolean);
  return arr.length ? arr : undefined;
};
const arrayToLines = (a: string[] | null | undefined): string => (a ?? []).join("\n");

function parseTerminology(s: string): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const line of s.split("\n")) {
    const m = line.match(/^\s*(.+?)\s*=\s*(.+?)\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return Object.keys(out).length ? out : undefined;
}
const terminologyToLines = (t: Record<string, string> | null | undefined): string =>
  Object.entries(t ?? {})
    .map(([k, v]) => `${k} = ${v}`)
    .join("\n");

/** O-09 — business context editor (owner BUSINESS_OWNER layer). */
export function ContextForm({ businessId }: { businessId: string }) {
  const query = useBusinessContext(businessId);
  const save = useSaveBusinessContext(businessId);
  const activate = useActivateContextVersion(businessId);
  const [reactivateId, setReactivateId] = useState<string | null>(null);

  const active = query.data?.active_owner ?? null;
  const superAdmin = query.data?.active_super_admin ?? null;

  const defaults = useMemo<Values>(
    () => ({
      brand_tone: active?.brand_tone ?? "",
      language: active?.language ?? "",
      services: arrayToLines(active?.services),
      products: arrayToLines(active?.products),
      areas_served: arrayToLines(active?.areas_served),
      emphasize: arrayToLines(active?.emphasize),
      avoid: arrayToLines(active?.avoid),
      seo_keywords: arrayToLines(active?.seo_keywords),
      preferred_terminology: terminologyToLines(active?.preferred_terminology),
      review_writing_preferences: active?.review_writing_preferences ?? "",
      additional_instructions: active?.additional_instructions ?? "",
    }),
    [active],
  );

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), values: defaults });

  if (query.isPending) return <ReviewLoading rows={5} label="Loading brand context" />;
  if (query.isError) return <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />;

  const apiError = save.error instanceof ApiError ? save.error : null;

  function onSubmit(values: Values) {
    const content: BusinessContextContent = {
      brand_tone: values.brand_tone?.trim() || undefined,
      language: values.language?.trim() || undefined,
      services: linesToArray(values.services ?? ""),
      products: linesToArray(values.products ?? ""),
      areas_served: linesToArray(values.areas_served ?? ""),
      emphasize: linesToArray(values.emphasize ?? ""),
      avoid: linesToArray(values.avoid ?? ""),
      seo_keywords: linesToArray(values.seo_keywords ?? ""),
      preferred_terminology: parseTerminology(values.preferred_terminology ?? ""),
      review_writing_preferences: values.review_writing_preferences?.trim() || undefined,
      additional_instructions: values.additional_instructions?.trim() || undefined,
    };
    save
      .mutateAsync(content)
      .then(() => reset(defaults))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 422) applyApiFieldErrors(err, setError);
      });
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {apiError && apiError.status !== 422 && <ErrorBanner message={reviewErrorMessage(apiError)} />}
        {save.isSuccess && !isDirty && (
          <p className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-xs text-success" role="status">
            Saved as a new active version.
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Brand tone" htmlFor="ctx-tone" error={errors.brand_tone?.message} hint="e.g. “warm, concise”">
            <Input id="ctx-tone" autoComplete="off" {...register("brand_tone")} />
          </FormField>
          <FormField label="Language" htmlFor="ctx-lang" error={errors.language?.message} hint="e.g. “en”, “en-GB”">
            <Input id="ctx-lang" autoComplete="off" {...register("language")} />
          </FormField>
        </div>

        {(
          [
            ["services", "Services", "One per line."],
            ["products", "Products", "One per line."],
            ["areas_served", "Areas served", "One per line."],
            ["emphasize", "Emphasize", "Things reviews should highlight. One per line."],
            ["avoid", "Avoid", "Words / claims reviews should not use. One per line."],
            ["seo_keywords", "SEO keywords", "One per line."],
          ] as const
        ).map(([name, label, hint]) => (
          <FormField key={name} label={label} htmlFor={`ctx-${name}`} hint={hint} error={errors[name]?.message}>
            <Textarea id={`ctx-${name}`} rows={3} {...register(name)} />
          </FormField>
        ))}

        <FormField
          label="Preferred terminology"
          htmlFor="ctx-term"
          hint="One mapping per line as “from = to”, e.g. “client = guest”."
          error={errors.preferred_terminology?.message}
        >
          <Textarea id="ctx-term" rows={3} {...register("preferred_terminology")} />
        </FormField>

        <FormField
          label="Review writing preferences"
          htmlFor="ctx-prefs"
          error={errors.review_writing_preferences?.message}
        >
          <Textarea id="ctx-prefs" rows={4} {...register("review_writing_preferences")} />
        </FormField>
        <FormField
          label="Additional instructions"
          htmlFor="ctx-extra"
          error={errors.additional_instructions?.message}
        >
          <Textarea id="ctx-extra" rows={4} {...register("additional_instructions")} />
        </FormField>

        <div className="flex items-center gap-2">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving…" : "Save as new version"}
          </Button>
          {isDirty && (
            <Button type="button" variant="ghost" onClick={() => reset(defaults)}>
              Discard changes
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Saving creates a new active version. Previous versions are kept and can be re-activated below.
        </p>
      </form>

      {/* Super-admin layer (read-only) */}
      <section aria-labelledby="ctx-sa" className="rounded-2xl border border-border bg-card p-4">
        <h3 id="ctx-sa" className="text-sm font-semibold">
          Super-admin context
        </h3>
        {superAdmin ? (
          <>
            <p className="mt-1 text-xs text-warning">
              A super-admin override is active. Where it conflicts with yours, the super-admin version wins.
            </p>
            <dl className="mt-3 space-y-1.5 text-xs">
              {superAdmin.brand_tone && (
                <div className="flex gap-2">
                  <dt className="w-32 shrink-0 text-muted-foreground">Brand tone</dt>
                  <dd>{superAdmin.brand_tone}</dd>
                </div>
              )}
              {superAdmin.emphasize?.length ? (
                <div className="flex gap-2">
                  <dt className="w-32 shrink-0 text-muted-foreground">Emphasize</dt>
                  <dd>{superAdmin.emphasize.join(", ")}</dd>
                </div>
              ) : null}
              {superAdmin.avoid?.length ? (
                <div className="flex gap-2">
                  <dt className="w-32 shrink-0 text-muted-foreground">Avoid</dt>
                  <dd>{superAdmin.avoid.join(", ")}</dd>
                </div>
              ) : null}
              {superAdmin.additional_instructions && (
                <div className="flex gap-2">
                  <dt className="w-32 shrink-0 text-muted-foreground">Instructions</dt>
                  <dd className="whitespace-pre-wrap">{superAdmin.additional_instructions}</dd>
                </div>
              )}
            </dl>
          </>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">No super-admin overrides for this business.</p>
        )}
      </section>

      {/* Version history */}
      <VersionHistory
        versions={query.data.versions}
        onReactivate={setReactivateId}
        pending={activate.isPending}
      />

      <ConfirmDialog
        open={!!reactivateId}
        onOpenChange={(o) => !o && setReactivateId(null)}
        title="Re-activate this version?"
        description="This makes the selected version the active owner context. Your current draft is not affected; a new version is not created."
        confirmLabel="Re-activate"
        loading={activate.isPending}
        onConfirm={() => {
          if (!reactivateId) return;
          activate.mutateAsync(reactivateId).finally(() => setReactivateId(null));
        }}
      />
    </div>
  );
}

function VersionHistory({
  versions,
  onReactivate,
  pending,
}: {
  versions: BusinessContextVersionResponse[];
  onReactivate: (id: string) => void;
  pending: boolean;
}) {
  if (!versions.length) return null;
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  return (
    <section aria-labelledby="ctx-history">
      <h3 id="ctx-history" className="text-sm font-semibold">
        Version history
      </h3>
      <ul className="mt-2 divide-y divide-border rounded-2xl border border-border">
        {sorted.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <span className="flex items-center gap-2">
              <span className="font-medium">v{v.version}</span>
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                {v.source === "SUPER_ADMIN" ? "Super admin" : "Owner"}
              </Badge>
              {v.is_active && (
                <Badge variant="secondary" className="bg-success/15 text-[10px] text-success">
                  Active
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(v.created_at), { addSuffix: true })}
              </span>
            </span>
            {!v.is_active && v.source === "BUSINESS_OWNER" && (
              <Button size="xs" variant="outline" disabled={pending} onClick={() => onReactivate(v.id)}>
                Re-activate
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
