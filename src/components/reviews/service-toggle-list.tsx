"use client";

import { useMemo, useState } from "react";
import { ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorBanner } from "@/components/shared/error-banner";
import { ButtonLink } from "@/components/reviews/button-link";
import { ReviewErrorState, ReviewLoading, ReviewEmptyState } from "@/components/reviews/review-states";
import { ApiError } from "@/services/error";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { cn } from "@/lib/utils";
import { useServiceOfferings, useSetServiceOfferings } from "@/hooks/review/useReviewServices";

/**
 * O-06 — service adopt-list. `GET /review/businesses/{id}/services` /
 * `PUT …` (replaces the enabled set). There is NO niche catalog to browse
 * (GAP-5) — when a business has no niche the panel points back to O-02.
 */
export function ServiceToggleList({ businessId }: { businessId: string }) {
  const query = useServiceOfferings(businessId);
  const save = useSetServiceOfferings(businessId);

  const serverEnabled = useMemo(
    () => new Set((query.data?.services ?? []).filter((s) => s.is_enabled).map((s) => s.id)),
    [query.data],
  );
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const current = selected ?? serverEnabled;
  const dirty =
    selected !== null &&
    (selected.size !== serverEnabled.size || [...selected].some((id) => !serverEnabled.has(id)));

  if (query.isPending) return <ReviewLoading rows={4} label="Loading services" />;
  if (query.isError) return <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />;

  const data = query.data;

  if (!data.niche_id) {
    return (
      <ReviewEmptyState
        icon={ListChecks}
        title="This business has no niche yet"
        message="Services come from the niche's catalog. Set a niche ID on the business first — a niche picker is coming (BACKEND GAP-5)."
        action={<ButtonLink href={`/reviews/businesses/${businessId}/edit`}>Edit business</ButtonLink>}
      />
    );
  }

  if (data.services.length === 0) {
    return (
      <ReviewEmptyState
        icon={ListChecks}
        title="No services in this catalog yet"
        message="This niche doesn't have any services defined yet. Check back later or contact support."
      />
    );
  }

  const services = [...data.services].sort((a, b) => a.position - b.position);
  const apiError = save.error instanceof ApiError ? save.error : null;

  function toggle(id: string) {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function onSave() {
    save
      .mutateAsync({ enabled_service_ids: [...current] })
      .then(() => setSelected(null))
      .catch(() => {});
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Turn on the services this business offers. These are what customers pick from on the review page.
      </p>

      {apiError && <ErrorBanner message={reviewErrorMessage(apiError)} />}

      <fieldset className="space-y-1.5">
        <legend className="sr-only">Services offered</legend>
        {services.map((s) => {
          const checked = current.has(s.id);
          return (
            <label
              key={s.id}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm",
                checked ? "border-primary bg-accent" : "border-border bg-card",
              )}
            >
              <Checkbox checked={checked} onCheckedChange={() => toggle(s.id)} className="mt-0.5" />
              <span>
                <span className="font-medium text-foreground">{s.name}</span>
                {s.description && (
                  <span className="mt-0.5 block text-xs text-muted-foreground">{s.description}</span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex items-center gap-3" aria-live="polite">
        <Button size="sm" onClick={onSave} disabled={!dirty || save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
        {dirty && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)} disabled={save.isPending}>
              Reset
            </Button>
            <span className="text-xs text-warning">Unsaved changes</span>
          </>
        )}
      </div>
    </div>
  );
}
